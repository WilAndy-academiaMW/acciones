// =============================================================================
// LÍNEAS PIVOTE POR RANGOS DEL 10% (MIN -> MAX DE TODA LA GRÁFICA)
// - Divide [minPrice, maxPrice] en tramos del 10% del rango total
// - En cada rango busca el precio con más toques/rebotes y traza la línea pivote
// =============================================================================

window.pivotes10Activos = window.pivotes10Activos || false;
window.pivotes10PrimitiveInstance = window.pivotes10PrimitiveInstance || null;

class Pivotes10Primitive {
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
        return [new Pivotes10PaneView(this._data, this._series)];
    }
}

class Pivotes10PaneView {
    constructor(data, series) {
        this._data = data;
        this._series = series;
    }
    renderer() {
        return new Pivotes10Renderer(this._data, this._series);
    }
    zOrder() {
        return 'top';
    }
}

class Pivotes10Renderer {
    constructor(data, series) {
        this._data = data;
        this._series = series;
    }
    draw(target) {
        target.useBitmapCoordinateSpace(scope => {
            const ctx = scope.context;
            const series = this._series;

            if (!this._data || this._data.length === 0) return;

            this._data.forEach(pivote => {
                const yPivot = series.priceToCoordinate(pivote.precio);
                if (yPivot === null || yPivot === undefined) return;

                const y = yPivot * scope.verticalPixelRatio;
                const width = scope.bitmapSize.width;

                // Línea pivote principal en el precio con más toques/rebotes del rango
                ctx.save();
                ctx.beginPath();
                ctx.setLineDash([6 * scope.horizontalPixelRatio, 4 * scope.horizontalPixelRatio]);
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.strokeStyle = '#f59e0b';
                ctx.lineWidth = 1.6 * scope.horizontalPixelRatio;
                ctx.stroke();
                ctx.restore();

                // Etiqueta compacta sobre la línea pivote
                const xTexto = 8 * scope.horizontalPixelRatio;
                const yTexto = y - (10 * scope.verticalPixelRatio);
                const texto = `🎯 $${pivote.precio.toFixed(2)} (${pivote.toques} toques · ${pivote.rangoLabel})`;

                ctx.font = `bold ${9 * scope.verticalPixelRatio}px "Courier New", monospace`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';

                const medidas = ctx.measureText(texto);
                const padding = 3 * scope.horizontalPixelRatio;
                const anchoTexto = medidas.width + (padding * 2);
                const altoTexto = 13 * scope.verticalPixelRatio;

                ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
                ctx.fillRect(xTexto - padding, yTexto - (altoTexto / 2), anchoTexto, altoTexto);

                ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
                ctx.lineWidth = 1 * scope.horizontalPixelRatio;
                ctx.strokeRect(xTexto - padding, yTexto - (altoTexto / 2), anchoTexto, altoTexto);

                ctx.fillStyle = '#fde68a';
                ctx.fillText(texto, xTexto, yTexto);
            });
        });
    }
}

/**
 * 1. Obtiene min y max de toda la gráfica.
 * 2. Saca el 10% del rango total -> divide la gráfica en rangos del 10%.
 * 3. En cada rango encuentra el precio que tuvo más toques/rebotes y devuelve esa línea pivote.
 */
function calcularLineasPivotePorRango10(velas) {
    if (!Array.isArray(velas) || velas.length === 0) return [];

    const velasValidas = velas
        .filter(v =>
            v &&
            Number.isFinite(Number(v.high)) &&
            Number.isFinite(Number(v.low)) &&
            Number.isFinite(Number(v.close))
        )
        .map(v => ({
            high: Number(v.high),
            low: Number(v.low),
            close: Number(v.close)
        }));

    if (velasValidas.length < 3) return [];

    let minPrice = Infinity;
    let maxPrice = -Infinity;
    for (let i = 0; i < velasValidas.length; i++) {
        if (velasValidas[i].low < minPrice) minPrice = velasValidas[i].low;
        if (velasValidas[i].high > maxPrice) maxPrice = velasValidas[i].high;
    }

    const rangoTotal = maxPrice - minPrice;
    if (!Number.isFinite(rangoTotal) || rangoTotal <= 0) return [];

    // 10% del rango total de toda la gráfica (10 tramos del 10%)
    const salto10 = rangoTotal * 0.10;
    const pivotes = [];

    for (let i = 0; i < 10; i++) {
        const inf = minPrice + (salto10 * i);
        const sup = (i === 9) ? maxPrice : (minPrice + (salto10 * (i + 1)));

        // Recolectar precios tocados/rebotados dentro de este rango [inf, sup]
        const puntosEnRango = [];

        for (let j = 0; j < velasValidas.length; j++) {
            const v = velasValidas[j];
            if (v.high >= inf && v.low <= sup) {
                const prev = j > 0 ? velasValidas[j - 1] : null;
                const next = j < velasValidas.length - 1 ? velasValidas[j + 1] : null;

                // Si hubo giro/rebote (subida o bajada), pesa un extra; igual cuenta toque
                let esRebote = false;
                if (prev && next) {
                    const reboteAlcista = v.low <= prev.low && v.low <= next.low;
                    const reboteBajista = v.high >= prev.high && v.high >= next.high;
                    esRebote = reboteAlcista || reboteBajista;
                }

                const precioRef = v.close;
                if (precioRef >= inf && precioRef <= sup) {
                    puntosEnRango.push({ precio: precioRef, esRebote });
                } else {
                    const clampPrecio = Math.min(Math.max(precioRef, inf), sup);
                    puntosEnRango.push({ precio: clampPrecio, esRebote });
                }
            }
        }

        if (puntosEnRango.length === 0) continue;

        // Buscar el precio dentro del rango con mayor concentración de toques/rebotes
        const tolerancia = Math.max((sup - inf) * 0.08, 1e-6);
        let mejorPrecio = puntosEnRango[0].precio;
        let mejorPuntaje = -1;
        let mejorToques = 0;

        for (let a = 0; a < puntosEnRango.length; a++) {
            const base = puntosEnRango[a].precio;
            let toquesCercanos = 0;
            let puntaje = 0;
            let sumaPrecios = 0;

            for (let b = 0; b < puntosEnRango.length; b++) {
                if (Math.abs(puntosEnRango[b].precio - base) <= tolerancia) {
                    toquesCercanos++;
                    puntaje += puntosEnRango[b].esRebote ? 2 : 1;
                    sumaPrecios += puntosEnRango[b].precio;
                }
            }

            if (puntaje > mejorPuntaje || (puntaje === mejorPuntaje && toquesCercanos > mejorToques)) {
                mejorPuntaje = puntaje;
                mejorToques = toquesCercanos;
                mejorPrecio = sumaPrecios / toquesCercanos;
            }
        }

        pivotes.push({
            precio: mejorPrecio,
            toques: mejorToques,
            puntaje: mejorPuntaje,
            rangoLabel: `${(i * 10)}-${((i + 1) * 10)}%`
        });
    }

    return pivotes.sort((a, b) => b.precio - a.precio);
}

function actualizarBotonPivotes10(activo) {
    const boton = document.querySelector('.dropdown-item[onclick*="toggleZonasPivotes10"]');
    if (!boton) return;

    if (activo) {
        boton.classList.add('active');
        boton.style.backgroundColor = '#b45309';
    } else {
        boton.classList.remove('active');
        boton.style.backgroundColor = '';
    }
}

window.toggleZonasPivotes10 = function() {
    if (window.pivotes10Activos) {
        window.pivotes10Activos = false;
        if (window.pivotes10PrimitiveInstance) {
            window.pivotes10PrimitiveInstance.updateData([]);
        }
        actualizarBotonPivotes10(false);
        console.log("🧹 Pivotes por rango 10% desactivados.");
        return;
    }

    if (!window.candlestickSeries) {
        console.warn("⚠️ window.candlestickSeries aún no está listo.");
        return;
    }

    const velas = window.seriesData;
    if (!Array.isArray(velas) || velas.length === 0) {
        console.warn("⚠️ No hay datos de velas cargadas.");
        return;
    }

    const pivotes = calcularLineasPivotePorRango10(velas);
    if (pivotes.length === 0) {
        console.warn("⚠️ No se pudieron calcular líneas pivote por rango del 10%.");
        return;
    }

    if (!window.pivotes10PrimitiveInstance) {
        window.pivotes10PrimitiveInstance = new Pivotes10Primitive();
        window.candlestickSeries.attachPrimitive(window.pivotes10PrimitiveInstance);
    }

    window.pivotes10Activos = true;
    window.pivotes10PrimitiveInstance.updateData(pivotes);
    actualizarBotonPivotes10(true);
    console.log(`✅ ${pivotes.length} líneas pivote (rangos 10% min-max) trazadas.`);
};

const esperarGraficoPivotes10 = setInterval(() => {
    if (window.candlestickSeries && typeof window.candlestickSeries.setData === 'function' && !window.__pivotes10Hooked) {
        window.__pivotes10Hooked = true;
        clearInterval(esperarGraficoPivotes10);

        const oldSetData10 = window.candlestickSeries.setData;
        window.candlestickSeries.setData = function(data) {
            const res = oldSetData10.call(this, data);

            if (window.pivotes10Activos) {
                setTimeout(() => {
                    window.pivotes10Activos = false;
                    window.toggleZonasPivotes10();
                }, 200);
            }
            return res;
        };

        console.log("✅ [Pivotes Rango 10%] Enganchado al gráfico.");
    }
}, 100);