// =============================================================================
// ZONAS PIVOTE (PIVOTES EXPLOSIVOS) - CÁLCULO LOCAL EN EL NAVEGADOR
// =============================================================================

window.pivotesActivos = false;
window.pivotesPrimitiveInstance = null;

// --- Primitiva ---
class PivotesPrimitive {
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
        return [new PivotesPaneView(this._data, this._series)];
    }
}

class PivotesPaneView {
    constructor(data, series) {
        this._data = data;
        this._series = series;
    }
    renderer() {
        return new PivotesRenderer(this._data, this._series);
    }
    zOrder() {
        return 'top';
    }
}

class PivotesRenderer {
    constructor(data, series) {
        this._data = data;
        this._series = series;
    }
    draw(target) {
        target.useBitmapCoordinateSpace(scope => {
            const ctx = scope.context;
            const series = this._series;

            if (!this._data || this._data.length === 0) return;

            this._data.forEach(zona => {
                const yTop = series.priceToCoordinate(zona.p_superior);
                const yBot = series.priceToCoordinate(zona.p_inferior);
                const yCenter = series.priceToCoordinate(zona.precio);
                
                if (yTop === null || yBot === null || yCenter === null) return;

                const bitmapYTop = yTop * scope.verticalPixelRatio;
                const bitmapYBot = yBot * scope.verticalPixelRatio;
                const height = Math.abs(bitmapYBot - bitmapYTop);
                const y = Math.min(bitmapYTop, bitmapYBot);
                const width = scope.bitmapSize.width;

                // 1. Fondo de la zona (más transparente)
                ctx.fillStyle = 'rgba(239, 83, 80, 0.10)';
                ctx.fillRect(0, y, width, height);

                // 2. Borde superior e inferior
                ctx.strokeStyle = 'rgba(239, 83, 80, 0.4)';
                ctx.lineWidth = 1 * scope.horizontalPixelRatio;
                ctx.strokeRect(0, y, width, height);
                
                // 3. Línea central punteada
                ctx.beginPath();
                ctx.setLineDash([3 * scope.horizontalPixelRatio, 3 * scope.horizontalPixelRatio]);
                ctx.moveTo(0, yCenter * scope.verticalPixelRatio);
                ctx.lineTo(width, yCenter * scope.verticalPixelRatio);
                ctx.strokeStyle = 'rgba(239, 83, 80, 0.7)';
                ctx.stroke();
                ctx.setLineDash([]);

                // 🔥 4. TEXTO CON LOS TOQUES (MÁS DISCRETO)
                const xTexto = 8 * scope.horizontalPixelRatio; 
                const yTexto = bitmapYTop + (8 * scope.verticalPixelRatio); 

                const texto = `⚡ ${zona.toques}`; // Solo el número para ahorrar espacio

                // Fuente más pequeña
                ctx.font = `bold ${9 * scope.verticalPixelRatio}px "Courier New", monospace`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';

                const medidas = ctx.measureText(texto);
                const padding = 3 * scope.horizontalPixelRatio;
                const anchoTexto = medidas.width + (padding * 2);
                const altoTexto = 12 * scope.verticalPixelRatio;

                // Fondo del texto
                ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
                ctx.fillRect(xTexto - padding, yTexto - (altoTexto / 2), anchoTexto, altoTexto);

                // Borde del fondo
                ctx.strokeStyle = 'rgba(239, 83, 80, 0.5)';
                ctx.lineWidth = 1 * scope.horizontalPixelRatio;
                ctx.strokeRect(xTexto - padding, yTexto - (altoTexto / 2), anchoTexto, altoTexto);

                // Texto
                ctx.fillStyle = '#fca5a5'; 
                ctx.fillText(texto, xTexto, yTexto);
            });
        });
    }
}

// --- FUNCIÓN PARA CALCULAR PIVOTES LOCALMENTE ---
function calcularPivotesLocales(velas, numZonas = 10, sensibilidad = 0.0015) {
    if (!velas || velas.length === 0) return [];

    const velasReales = velas.filter(v => v && v.high !== undefined && v.low !== undefined);
    if (velasReales.length < 10) return [];

    let minPrice = Infinity;
    let maxPrice = -Infinity;
    velasReales.forEach(v => {
        if (v.low < minPrice) minPrice = v.low;
        if (v.high > maxPrice) maxPrice = v.high;
    });

    if (minPrice === Infinity || maxPrice === -Infinity) return [];

    const rangoTotal = maxPrice - minPrice;
    const pasoPrecio = rangoTotal * 0.01; 
    
    let candidatos = [];
    for (let p = minPrice; p <= maxPrice; p += pasoPrecio) {
        const pSup = p * (1 + sensibilidad);
        const pInf = p * (1 - sensibilidad);
        
        let toques = 0;
        velasReales.forEach(v => {
            if (v.high >= pInf && v.low <= pSup) {
                toques++;
            }
        });

        candidatos.push({
            precio: p,
            p_superior: pSup,
            p_inferior: pInf,
            toques: toques
        });
    }

    candidatos.sort((a, b) => b.toques - a.toques);

    const zonasFinales = [];
    
    // FILTRO DE SEPARACIÓN (2% para que no se peguen)
    for (let c of candidatos) {
        if (zonasFinales.length >= numZonas) break;
        
        const distanciaMinima = rangoTotal * 0.02; 
        const esLejana = zonasFinales.every(z => 
            Math.abs(c.precio - z.precio) > distanciaMinima
        );
        
        if (esLejana) {
            zonasFinales.push(c);
        }
    }

    return zonasFinales.sort((a, b) => b.precio - a.precio);
}

// --- FUNCIÓN PRINCIPAL (Toggle) ---
window.toggleZonasPivotes = function() {
    if (window.pivotesActivos) {
        window.pivotesActivos = false;
        if (window.pivotesPrimitiveInstance) {
            window.pivotesPrimitiveInstance.updateData([]);
        }
        actualizarBotonPivotes(false);
        console.log("🧹 Pivotes desactivados.");
        return;
    }

    const velas = window.seriesData;
    if (!velas || velas.length === 0) {
        console.warn("⚠️ No hay datos de velas cargadas.");
        return;
    }

    // 🔥 AQUÍ APLICAMOS LA SENSIBILIDAD FINA (0.15%)
    const zonas = calcularPivotesLocales(velas, 10, 0.0010);
    
    if (zonas.length === 0) {
        console.warn("⚠️ No se pudieron calcular zonas pivote.");
        return;
    }

    if (!window.pivotesPrimitiveInstance) {
        window.pivotesPrimitiveInstance = new PivotesPrimitive();
        window.candlestickSeries.attachPrimitive(window.pivotesPrimitiveInstance);
    }

    window.pivotesActivos = true;
    window.pivotesPrimitiveInstance.updateData(zonas);
    actualizarBotonPivotes(true);
    
    console.log(`✅ ${zonas.length} zonas pivote calculadas y dibujadas.`);
};

// Función para actualizar el botón visualmente
function actualizarBotonPivotes(activo) {
    const boton = document.querySelector('.dropdown-item[onclick="toggleZonasPivotes()"]');
    if (!boton) return;

    if (activo) {
        boton.classList.add('active');
        boton.style.backgroundColor = '#d97706';
    } else {
        boton.classList.remove('active');
        boton.style.backgroundColor = '';
    }
}

// --- Escuchar cambios de temporalidad/moneda para recalcular ---
const esperarGraficoPivotes = setInterval(() => {
    if (window.candlestickSeries) {
        clearInterval(esperarGraficoPivotes);

        const oldSetDataPivotes = window.candlestickSeries.setData;
        window.candlestickSeries.setData = function(data) {
            oldSetDataPivotes.call(this, data);
            
            if (window.pivotesActivos) {
                setTimeout(() => {
                    window.pivotesActivos = false;
                    window.toggleZonasPivotes();
                }, 200);
            }
        };
        
        console.log("✅ [Pivotes] Enganchado al gráfico.");
    }
}, 100);

window.toggleZonasPivotes = window.toggleZonasPivotes;