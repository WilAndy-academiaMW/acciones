// ==========================================
// LIQUIDEZ POR APALANCAMIENTO (OPTIMIZADA Y LIMPIA)
// ==========================================

window.liquidezActiva = false; 
window.liquidezPrimitiveInstance = null;

const LIQ_CONFIG = {
    lookback: 100,
    toleranciaPct: 0.005, 
    minIntensidadPct: 0.30, // Filtra el ruido dejando solo el 70% de niveles con mayor peso
    colorAlta: 'rgba(255, 50, 50, 0.9)',
    colorMed: 'rgba(255, 165, 0, 0.7)',
    colorBaja: 'rgba(255, 255, 0, 0.4)'
};

// --- Primitiva ---
class LiquidezPrimitive {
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
    detached() { this._chart = null; this._series = null; }
    
    updateData(data) { 
        this._data = data; 
        if (this._requestUpdate) this._requestUpdate(); 
    }
    
    paneViews() { 
        return [new LiquidezPaneView(this._data, this._series)]; 
    }
}

class LiquidezPaneView {
    constructor(data, series) { 
        this._data = data; 
        this._series = series; 
    }
    renderer() { 
        return new LiquidezRenderer(this._data, this._series); 
    }
    zOrder() { return 'top'; }
}

class LiquidezRenderer {
    constructor(data, series) { 
        this._data = data; 
        this._series = series; 
    }
    draw(target) {
        target.useBitmapCoordinateSpace(scope => {
            const ctx = scope.context;
            const series = this._series;
            
            if (!this._data || this._data.length === 0) return;

            this._data.forEach(nivel => {
                const y = series.priceToCoordinate(nivel.precio);
                if (y === null) return;

                const bitmapY = y * scope.verticalPixelRatio;
                const width = scope.bitmapSize.width; 

                let color = LIQ_CONFIG.colorBaja;
                let lineWidth = 1;
                if (nivel.intensidad >= 0.66) { color = LIQ_CONFIG.colorAlta; lineWidth = 3; }
                else if (nivel.intensidad >= 0.33) { color = LIQ_CONFIG.colorMed; lineWidth = 2; }

                ctx.fillStyle = color;
                ctx.fillRect(0, bitmapY - (lineWidth * scope.verticalPixelRatio / 2), width, lineWidth * scope.verticalPixelRatio);
            });
        });
    }
}

// --- Función principal ---
window.actualizarLiquidez = function(datosVelas) {
    if (!window.liquidezActiva) return; 
    if (!window.candlestickSeries) return;
    if (!datosVelas && window.seriesData) datosVelas = window.seriesData;
    if (!datosVelas || datosVelas.length === 0) return;

    const velasReales = datosVelas.filter(v => v && v.close !== undefined);
    if (velasReales.length === 0) return;

    const startIndex = Math.max(0, velasReales.length - LIQ_CONFIG.lookback);
    const velasAnalisis = velasReales.slice(startIndex);
    const precioActual = velasAnalisis[velasAnalisis.length - 1].close;

    if (!precioActual || isNaN(precioActual)) return;

    if (!window.liquidezPrimitiveInstance) {
        window.liquidezPrimitiveInstance = new LiquidezPrimitive();
        window.candlestickSeries.attachPrimitive(window.liquidezPrimitiveInstance);
    }

    const apalancamientos = [
        { disp: 0.01, peso: 4 }, 
        { disp: 0.02, peso: 3 }, 
        { disp: 0.04, peso: 2 }, 
        { disp: 0.10, peso: 1 }  
    ];

    let nivelesMap = new Map();

    velasAnalisis.forEach((vela, index) => {
        const pesoVolumen = vela.volume || 1;
        const decaimiento = 1 - (index / velasAnalisis.length);
        const pesoTotal = pesoVolumen * decaimiento;

        apalancamientos.forEach(ap => {
            const precioShort = vela.high * (1 + ap.disp);
            const precioLong = vela.low * (1 - ap.disp);

            const addLevel = (p, esShort) => {
                const key = Math.round(p * 100) / 100;
                if (!nivelesMap.has(key)) {
                    nivelesMap.set(key, { precio: key, esShort: esShort, intensidad: 0 });
                }
                nivelesMap.get(key).intensidad += pesoTotal * ap.peso;
            };

            addLevel(precioShort, true);
            addLevel(precioLong, false);
        });
    });

    let niveles = Array.from(nivelesMap.values());
    if (niveles.length === 0) return;

    let maxIntensidad = Math.max(...niveles.map(n => n.intensidad), 1);
    
    // --- FILTRADO INTELIGENTE Y LIMPIEZA DE LÍNEAS ---
    const nivelesFiltrados = niveles
        .map(n => ({
            precio: n.precio,
            esShort: n.esShort,
            intensidad: n.intensidad / maxIntensidad
        }))
        .filter(n => {
            // 1. Descartar niveles con intensidad muy baja (ruido)
            if (n.intensidad < LIQ_CONFIG.minIntensidadPct) return false;

            // 2. Descartar liquidez YA CONSUMIDA / ATRAVESADA por el precio actual
            if (n.esShort && precioActual >= n.precio) return false; // Short ya superado hacia arriba
            if (!n.esShort && precioActual <= n.precio) return false; // Long ya superado hacia abajo

            return true;
        });

    // Ordenar por mayor intensidad y limitar a los 20 niveles más importantes para no saturar
    nivelesFiltrados.sort((a, b) => b.intensidad - a.intensidad);
    const topNiveles = nivelesFiltrados.slice(0, 20); 

    // Ordenar para que los más fuertes se dibujen correctamente
    topNiveles.sort((a, b) => a.intensidad - b.intensidad);

    if (topNiveles.length > 0) {
        window.liquidezPrimitiveInstance.updateData(topNiveles);
        console.log(`✅ Liquidez limpia: ${topNiveles.length} niveles mostrados.`);
    } else {
        window.liquidezPrimitiveInstance.updateData([]);
    }
};

// --- Botón (Toggle) ---
window.toggleLiquidez = function() {
    window.liquidezActiva = !window.liquidezActiva;
    
    if (!window.liquidezPrimitiveInstance && window.candlestickSeries) {
        window.liquidezPrimitiveInstance = new LiquidezPrimitive();
        window.candlestickSeries.attachPrimitive(window.liquidezPrimitiveInstance);
    }

    if (window.liquidezPrimitiveInstance) {
        if (!window.liquidezActiva) {
            window.liquidezPrimitiveInstance.updateData([]);
        } else {
            if (window.seriesData) window.actualizarLiquidez();
        }
    }
    console.log(`Liquidez ${window.liquidezActiva ? 'Activada' : 'Desactivada'}`);
};

// 🔥 ENGANCHARSE AL GRÁFICO
const esperarGraficoLiq = setInterval(() => {
    if (window.candlestickSeries) {
        clearInterval(esperarGraficoLiq);
        
        const oldSetDataLiq = window.candlestickSeries.setData;
        window.candlestickSeries.setData = function(data) {
            oldSetDataLiq.call(this, data);
            
            setTimeout(() => {
                if (window.liquidezActiva) window.actualizarLiquidez(data);
            }, 150); 
        };
        
        console.log("✅ [Liquidez] Enganchada al gráfico.");
    }
}, 100);