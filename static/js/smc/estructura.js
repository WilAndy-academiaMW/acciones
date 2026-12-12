// =============================================================================
// BOS / CHoCH - ESTRUCTURA RECIENTE (LÍNEAS SEGMENTADAS)
// =============================================================================

window.estructuraActiva = false;
window.estructuraPrimitiveInstance = null;

// --- Primitiva ---
class EstructuraPrimitive {
    constructor() {
        this._data = [];
        this._chart = null;
        this._series = null;
        this._timeScale = null;
        this._requestUpdate = null;
    }
    attached(param) {
        this._chart = param.chart;
        this._series = param.series;
        this._timeScale = param.chart.timeScale();
        this._requestUpdate = param.requestUpdate;
    }
    detached() {
        this._chart = null;
        this._series = null;
        this._timeScale = null;
    }
    updateData(data) {
        this._data = data;
        if (this._requestUpdate) this._requestUpdate();
    }
    paneViews() {
        return [new EstructuraPaneView(this._data, this._series, this._timeScale)];
    }
}

class EstructuraPaneView {
    constructor(data, series, timeScale) {
        this._data = data;
        this._series = series;
        this._timeScale = timeScale;
    }
    renderer() {
        return new EstructuraRenderer(this._data, this._series, this._timeScale);
    }
    zOrder() {
        return 'top';
    }
}

class EstructuraRenderer {
    constructor(data, series, timeScale) {
        this._data = data;
        this._series = series;
        this._timeScale = timeScale;
    }
    draw(target) {
        target.useBitmapCoordinateSpace(scope => {
            const ctx = scope.context;
            const series = this._series;
            const timeScale = this._timeScale;

            if (!this._data || this._data.length === 0) return;

            this._data.forEach(item => {
                // Si no tiene coordenadas de tiempo, no podemos dibujar
                if (!item.timeStart || !item.timeEnd) return;

                const y = series.priceToCoordinate(item.precio);
                if (y === null) return;

                const xStart = timeScale.timeToCoordinate(item.timeStart);
                const xEnd = timeScale.timeToCoordinate(item.timeEnd);

                if (xStart === null || xEnd === null) return;

                const bitmapY = y * scope.verticalPixelRatio;
                const bXStart = xStart * scope.horizontalPixelRatio;
                const bXEnd = xEnd * scope.horizontalPixelRatio;
                const ancho = bXEnd - bXStart;

                if (ancho <= 0) return; // Si la vela de fin es antes que la de inicio, no dibujar

                let colorLinea = item.color;
                let estiloLinea = item.estilo;

                if (item.tipo === 'Futuro_CHoCH') {
                    estiloLinea = [6 * scope.horizontalPixelRatio, 4 * scope.horizontalPixelRatio];
                }

                // Dibujar la línea segmentada
                ctx.beginPath();
                ctx.setLineDash(estiloLinea);
                ctx.moveTo(bXStart, bitmapY);
                ctx.lineTo(bXEnd, bitmapY);
                ctx.strokeStyle = colorLinea;
                ctx.lineWidth = 2 * scope.horizontalPixelRatio;
                ctx.stroke();
                ctx.setLineDash([]);

                // Dibujar la etiqueta al final del segmento
                const texto = item.label;
                const xTexto = bXEnd + (5 * scope.horizontalPixelRatio);
                const yTexto = bitmapY - (8 * scope.verticalPixelRatio);

                ctx.font = `bold ${9 * scope.verticalPixelRatio}px "Courier New", monospace`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'bottom';

                const medidas = ctx.measureText(texto);
                const padding = 3 * scope.horizontalPixelRatio;
                const anchoTexto = medidas.width + (padding * 2);
                const altoTexto = 12 * scope.verticalPixelRatio;

                ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
                ctx.fillRect(xTexto - padding, yTexto - altoTexto, anchoTexto, altoTexto);

                ctx.strokeStyle = colorLinea;
                ctx.lineWidth = 1 * scope.horizontalPixelRatio;
                ctx.strokeRect(xTexto - padding, yTexto - altoTexto, anchoTexto, altoTexto);

                ctx.fillStyle = colorLinea;
                ctx.fillText(texto, xTexto, yTexto - (2 * scope.verticalPixelRatio));
            });
        });
    }
}

// --- FUNCIÓN DE DETECCIÓN ---
function calcularEstructuraReciente(velas) {
    const velasReales = velas.filter(v => v && v.high !== undefined && v.low !== undefined);
    if (velasReales.length < 10) return [];

    const swingLength = 3;
    let swingHighs = [];
    let swingLows = [];
    let tendencia = 0;
    let ultimoSwingHigh = null;
    let ultimoSwingLow = null;
    
    let eventos = [];

    for (let i = swingLength; i < velasReales.length - swingLength; i++) {
        const vela = velasReales[i];
        const ventana = velasReales.slice(i - swingLength, i + swingLength + 1);

        const esHigh = ventana.every(v => v.high <= vela.high);
        if (esHigh) {
            ultimoSwingHigh = { precio: vela.high, time: vela.time, indice: i };
        }

        const esLow = ventana.every(v => v.low >= vela.low);
        if (esLow) {
            ultimoSwingLow = { precio: vela.low, time: vela.time, indice: i };
        }

        if (ultimoSwingHigh && vela.close > ultimoSwingHigh.precio) {
            if (tendencia === -1) {
                eventos.push({ tipo: 'CHoCH', precio: ultimoSwingHigh.precio, timeStart: ultimoSwingHigh.time, timeEnd: vela.time });
            } else {
                eventos.push({ tipo: 'BOS', precio: ultimoSwingHigh.precio, timeStart: ultimoSwingHigh.time, timeEnd: vela.time });
            }
            tendencia = 1;
            ultimoSwingHigh = null;
        }

        if (ultimoSwingLow && vela.close < ultimoSwingLow.precio) {
            if (tendencia === 1) {
                eventos.push({ tipo: 'CHoCH', precio: ultimoSwingLow.precio, timeStart: ultimoSwingLow.time, timeEnd: vela.time });
            } else {
                eventos.push({ tipo: 'BOS', precio: ultimoSwingLow.precio, timeStart: ultimoSwingLow.time, timeEnd: vela.time });
            }
            tendencia = -1;
            ultimoSwingLow = null;
        }
    }

    const ultimosCHoCH = eventos.filter(e => e.tipo === 'CHoCH').slice(-2);
    const ultimosBOS = eventos.filter(e => e.tipo === 'BOS').slice(-2);
    const ultimaVela = velasReales[velasReales.length - 1];

    let resultado = [];

    // CHoCH (Naranja el último, Rojo el penúltimo)
    ultimosCHoCH.forEach((e, idx) => {
        let color = idx === 0 ? '#ef4444' : '#f97316';
        let label = idx === 0 ? 'CHoCH Ant' : 'CHoCH';
        resultado.push({ precio: e.precio, color: color, estilo: [], label: label, tipo: 'CHoCH', timeStart: e.timeStart, timeEnd: e.timeEnd });
    });

    // BOS (Azul el último, Verde el penúltimo)
    ultimosBOS.forEach((e, idx) => {
        let color = idx === 0 ? '#22c55e' : '#3b82f6';
        let label = idx === 0 ? 'BOS Ant' : 'BOS';
        resultado.push({ precio: e.precio, color: color, estilo: [], label: label, tipo: 'BOS', timeStart: e.timeStart, timeEnd: e.timeEnd });
    });

    // Futuro CHoCH (Violeta) - Este sí va desde el pivote hasta el final
    if (tendencia === 1 && ultimoSwingLow) {
        resultado.push({
            precio: ultimoSwingLow.precio,
            color: '#a855f7',
            estilo: [6, 4],
            label: 'Futuro CHoCH',
            tipo: 'Futuro_CHoCH',
            timeStart: ultimoSwingLow.time,
            timeEnd: ultimaVela.time // Se extiende hasta la última vela
        });
    } else if (tendencia === -1 && ultimoSwingHigh) {
        resultado.push({
            precio: ultimoSwingHigh.precio,
            color: '#a855f7',
            estilo: [6, 4],
            label: 'Futuro CHoCH',
            tipo: 'Futuro_CHoCH',
            timeStart: ultimoSwingHigh.time,
            timeEnd: ultimaVela.time
        });
    }

    return resultado;
}

// --- FUNCIÓN PRINCIPAL (Toggle) ---
window.toggleEstructura = function() {
    if (window.estructuraActiva) {
        window.estructuraActiva = false;
        if (window.estructuraPrimitiveInstance) {
            window.estructuraPrimitiveInstance.updateData([]);
        }
        actualizarBotonEstructura(false);
        console.log("🧹 Estructura desactivada.");
        return;
    }

    const velas = window.seriesData;
    if (!velas || velas.length === 0) return;

    const eventos = calcularEstructuraReciente(velas);

    if (eventos.length === 0) {
        console.warn("⚠️ No se detectaron estructuras recientes.");
        return;
    }

    if (!window.estructuraPrimitiveInstance) {
        window.estructuraPrimitiveInstance = new EstructuraPrimitive();
        window.candlestickSeries.attachPrimitive(window.estructuraPrimitiveInstance);
    }

    window.estructuraActiva = true;
    window.estructuraPrimitiveInstance.updateData(eventos);
    actualizarBotonEstructura(true);
    
    console.log(`✅ ${eventos.length} niveles de estructura dibujados.`);
};

// Función para actualizar el botón visualmente
function actualizarBotonEstructura(activo) {
    const boton = document.querySelector('.dropdown-item[onclick="toggleEstructura()"]');
    if (!boton) return;

    if (activo) {
        boton.classList.add('active');
        boton.style.backgroundColor = '#3b82f6'; 
    } else {
        boton.classList.remove('active');
        boton.style.backgroundColor = '';
    }
}

// --- Escuchar cambios ---
const esperarGraficoEstructura = setInterval(() => {
    if (window.candlestickSeries) {
        clearInterval(esperarGraficoEstructura);

        const oldSetDataEstructura = window.candlestickSeries.setData;
        window.candlestickSeries.setData = function(data) {
            oldSetDataEstructura.call(this, data);
            
            if (window.estructuraActiva) {
                setTimeout(() => {
                    window.estructuraActiva = false;
                    window.toggleEstructura();
                }, 200);
            }
        };
        
        console.log("✅ [Estructura] Enganchado al gráfico.");
    }
}, 100);

window.toggleEstructura = window.toggleEstructura;