// ==========================================
// FVG (Fair Value Gaps) - Estable
// ==========================================

window.fvgActivo = false; // 🔥 Por defecto empieza APAGADO
window.fvgPrimitiveInstance = null;

// --- Primitiva ---
class FVGPrimitive {
    constructor() {
        this._data = [];
        this._chart = null;
        this._series = null;
        this._requestUpdate = null;
    }
    attached(param) {
        this._chart = param.chart;
        this._series = param.series;
        this._requestUpdate = param.requestUpdate;
    }
    detached() {
        this._chart = null;
        this._series = null;
    }
    updateData(data) {
        this._data = data;
        if (this._requestUpdate) this._requestUpdate();
    }
    paneViews() {
        return [new FVGPaneView(this._data, this._series)];
    }
}

class FVGPaneView {
    constructor(data, series) {
        this._data = data;
        this._series = series;
    }
    renderer() {
        return new FVGRenderer(this._data, this._series);
    }
    zOrder() {
        return 'top';
    }
}

class FVGRenderer {
    constructor(data, series) {
        this._data = data;
        this._series = series;
    }
    draw(target) {
        target.useBitmapCoordinateSpace(scope => {
            const ctx = scope.context;
            const series = this._series;

            // Si no hay datos, no dibujar
            if (!this._data || this._data.length === 0) return;

            this._data.forEach(fvg => {
                const yTop = series.priceToCoordinate(fvg.top);
                const yBot = series.priceToCoordinate(fvg.bot);
                
                if (yTop === null || yBot === null) return;

                const bitmapYTop = yTop * scope.verticalPixelRatio;
                const bitmapYBot = yBot * scope.verticalPixelRatio;
                const height = Math.abs(bitmapYBot - bitmapYTop);
                const y = Math.min(bitmapYTop, bitmapYBot);
                
                // Dibujar de lado a lado (como la liquidez)
                const width = scope.bitmapSize.width;

                // Relleno semitransparente
                ctx.fillStyle = fvg.isBull ? 'rgba(0, 255, 136, 0.2)' : 'rgba(255, 107, 107, 0.2)';
                ctx.fillRect(0, y, width, height);

                // Borde
                ctx.strokeStyle = fvg.isBull ? 'rgba(0, 255, 136, 0.5)' : 'rgba(255, 107, 107, 0.5)';
                ctx.lineWidth = 1 * scope.horizontalPixelRatio;
                ctx.strokeRect(0, y, width, height);
            });
        });
    }
}

// --- Función para calcular y actualizar los FVG ---
window.actualizarFVG = function(datosVelas) {
    if (!window.fvgActivo) return; 
    if (!window.candlestickSeries) return;
    if (!datosVelas && window.seriesData) datosVelas = window.seriesData;
    if (!datosVelas || datosVelas.length === 0) return;

    // Filtrar velas reales (sin los espacios en blanco del final)
    const velasReales = datosVelas.filter(v => v && v.high !== undefined && v.low !== undefined);
    if (velasReales.length === 0) return;

    if (!window.fvgPrimitiveInstance) {
        window.fvgPrimitiveInstance = new FVGPrimitive();
        window.candlestickSeries.attachPrimitive(window.fvgPrimitiveInstance);
    }

    let fvgsActivos = []; 

    for (let i = 2; i < velasReales.length; i++) {
        const velaActual = velasReales[i];
        const velaHace2 = velasReales[i - 2];

        if (!velaActual.high || !velaActual.low || !velaHace2.high || !velaHace2.low) continue;

        // 1. Comprobar si la vela actual CONSUME alguno de los FVG activos
        for (let j = fvgsActivos.length - 1; j >= 0; j--) {
            let fvg = fvgsActivos[j];
            if (fvg.isBull) {
                if (velaActual.low <= fvg.top) fvgsActivos.splice(j, 1);
            } else {
                if (velaActual.high >= fvg.bot) fvgsActivos.splice(j, 1);
            }
        }

        // 2. Comprobar si la vela actual CREA un nuevo FVG
        let esAlcista = false;
        let topFVG, botFVG;
        let esNuevoFVG = false;

        if (velaActual.low > velaHace2.high) {
            esAlcista = true;
            botFVG = velaHace2.high; 
            topFVG = velaActual.low; 
            esNuevoFVG = true;
        } else if (velaActual.high < velaHace2.low) {
            esAlcista = false;
            botFVG = velaActual.high; 
            topFVG = velaHace2.low;  
            esNuevoFVG = true;
        }

        if (esNuevoFVG) {
            fvgsActivos.push({ top: topFVG, bot: botFVG, isBull: esAlcista });
        }
    }

    window.fvgPrimitiveInstance.updateData(fvgsActivos);
    console.log(`✅ FVG no consumidos en pantalla: ${fvgsActivos.length}`);
};

// --- Botón (Toggle) ---
window.toggleFVG = function() {
    window.fvgActivo = !window.fvgActivo;
    
    // Si la primitiva no existe, la creamos ahora
    if (!window.fvgPrimitiveInstance && window.candlestickSeries) {
        window.fvgPrimitiveInstance = new FVGPrimitive();
        window.candlestickSeries.attachPrimitive(window.fvgPrimitiveInstance);
    }

    if (window.fvgPrimitiveInstance) {
        if (!window.fvgActivo) {
            window.fvgPrimitiveInstance.updateData([]);
        } else {
            if (window.seriesData) window.actualizarFVG(window.seriesData);
        }
    }
    console.log(`FVG ${window.fvgActivo ? 'Activados' : 'Desactivados'}`);
};

// 🔥 ENGANCHARSE AL GRÁFICO (A prueba de balas)
const esperarGraficoFVG = setInterval(() => {
    if (window.candlestickSeries) {
        clearInterval(esperarGraficoFVG);

        const oldSetData = window.candlestickSeries.setData;
        window.candlestickSeries.setData = function(data) {
            oldSetData.call(this, data);
            
            // Un pequeño delay para que TradingView termine de calcular el zoom
            setTimeout(() => {
                if (window.fvgActivo) window.actualizarFVG(data);
            }, 150);
        };
        
        console.log("✅ [FVG] Enganchado al gráfico correctamente.");
    }
}, 100);