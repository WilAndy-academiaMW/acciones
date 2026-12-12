// ==========================================
// 1. VARIABLES GLOBALES UNIFICADAS
// ==========================================
window.monedaActual = 'AAPLB/USDT';
window.temporalidadActual = '1d';
window.candlestickSeries = null;
window.chart = null;
window.seriesData = [];
window.mainData = [];
window.lineasFibo = [];
window.snLines = [];
window.rectLines = [];
window.trendLines = [];
window.rectangles = window.rectangles || [];
window.horizontalLines = window.horizontalLines || [];
window.riesgosGuardados = window.riesgosGuardados || [];
window.puntosPendientes = window.puntosPendientes || [];
window.puntosRectangulo = window.puntosRectangulo || [];
window.reglasGuardadas = [];
window.panelCVDActivo = window.panelCVDActivo || false;

// Cantidad de períodos futuros (whitespace) a la derecha de la última vela
const PERIODOS_FUTUROS = 120;

const chartElement = document.getElementById('chart');

// ==========================================
// 2. MENÚS DESPLEGABLES (NAV)
// ==========================================
document.querySelectorAll('.dropdown-content').forEach(menu => {
    menu.style.display = 'none';
});

document.addEventListener('click', function(event) {
    const trigger = event.target.closest('.dropdown-trigger');

    if (trigger) {
        const parent = trigger.closest('.dropdown');
        const menu = parent.querySelector('.dropdown-content');

        document.querySelectorAll('.dropdown-content').forEach(m => {
            if (m !== menu) m.style.display = 'none';
        });

        if (menu.style.display === 'block') {
            menu.style.display = 'none';
        } else {
            menu.style.display = 'block';
        }
    } else {
        document.querySelectorAll('.dropdown-content').forEach(m => {
            m.style.display = 'none';
        });
    }
});

// ==========================================
// 3. INICIALIZACIÓN DEL GRÁFICO
// ==========================================
window.chart = LightweightCharts.createChart(chartElement, {
    width: chartElement.clientWidth,
    height: chartElement.clientHeight,
    layout: {
        background: { color: '#0b0e11' },
        textColor: '#d1d4dc',
        fontSize: 12,
    },
    grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.05)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.05)' }
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
    timeScale: {
        visible: true,
        timeVisible: true,
        borderColor: '#485c7b',
        barSpacing: 10,
        rightOffset: 35,
        minBarSpacing: 0.5,
        fixLeftEdge: false,
        fixRightEdge: false,
        shiftVisibleRangeOnNewBar: true,
    },
    rightPriceScale: {
        borderColor: '#485c7b',
        visible: true,
        autoScale: true,
        mode: LightweightCharts.PriceScaleMode.Normal,
    },
    handleScroll: true,
    handleScale: true,
});

// Auto-resizer
const resizeObserver = new ResizeObserver(entries => {
    if (entries.length === 0 || !entries[0].contentRect) return;
    const { width, height } = entries[0].contentRect;
    window.chart.applyOptions({ width: width, height: height });
});
resizeObserver.observe(chartElement);

// ==========================================
// 4. CONFIGURACIÓN DE LA SERIE DE VELAS
// ==========================================
window.candlestickSeries = window.chart.addCandlestickSeries({
    upColor: '#26a69a',
    downColor: '#ef5350',
    borderVisible: false,
    wickUpColor: '#26a69a',
    wickDownColor: '#ef5350',
    priceScaleId: 'right',
});
window.lineSeries = window.candlestickSeries;

// ==========================================
// 5. CARGA DE DATOS DESDE API + PERÍODOS FUTUROS
// ==========================================
function getMsPorTemporalidad(tf) {
    const msTF = {
        '1m': 60000,
        '5m': 300000,
        '15m': 900000,
        '30m': 1800000,
        '1h': 3600000,
        '2h': 7200000,
        '4h': 14400000,
        '1d': 86400000,
        '1wk': 604800000,
        '1w': 604800000,
        '1mo': 2592000000
    };
    return msTF[tf] || 86400000;
}

function formatearTiempoPorTF(ms, tf) {
    if (tf === '1d' || tf === '1w' || tf === '1wk' || tf === '1mo') {
        return new Date(ms).toISOString().split('T')[0];
    }
    return Math.floor(ms / 1000);
}

async function cargarGrafica() {
    const tf = window.temporalidadActual;
    const API_BASE = 'http://169.58.224.115:7500';

    const simboloUrl = encodeURIComponent(window.monedaActual);
    const url = `${API_BASE}/api/velas?simbolo=${simboloUrl}&tf=${tf}`;

    console.log("Intentando cargar velas desde la API:", url);

    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

        const resJson = await response.json();
        const rawData = resJson.data;

        if (!rawData || rawData.length === 0) {
            console.error("❌ La API devolvió 0 velas");
            return;
        }

        const primerTs = parseInt(rawData[0].timestamp, 10);
        const tsTruncado = (!isNaN(primerTs) && primerTs < 10**10);

        let formattedData;

        if (tsTruncado) {
            const fechaBase = (tf === '1wk')
                ? new Date('2020-01-06T00:00:00Z')
                : new Date('2020-01-01T00:00:00Z');
            const msPorVela = (tf === '1wk') ? 7 * 86400000 : 30 * 86400000;

            formattedData = rawData.map((row, idx) => {
                const fecha = new Date(fechaBase.getTime() + idx * msPorVela);
                const finalTime = fecha.toISOString().split('T')[0];

                return {
                    time: finalTime,
                    open: row.open,
                    high: row.high,
                    low: row.low,
                    close: row.close,
                    volume: row.volume,
                };
            });
        } else {
            formattedData = rawData.map(row => {
                const tsNum = parseInt(row.timestamp, 10);
                const dateObj = new Date(tsNum);
                if (isNaN(dateObj.getTime())) return null;

                let finalTime = formatearTiempoPorTF(dateObj.getTime(), tf);

                return {
                    time: finalTime,
                    open: row.open,
                    high: row.high,
                    low: row.low,
                    close: row.close,
                    volume: row.volume,
                };
            }).filter(item => item !== null);
        }

        formattedData.sort((a, b) => {
            const t1 = typeof a.time === 'string' ? new Date(a.time).getTime() : a.time * 1000;
            const t2 = typeof b.time === 'string' ? new Date(b.time).getTime() : b.time * 1000;
            return t1 - t2;
        });

        // Inyección de períodos futuros (Whitespace) para proyectar líneas y dibujos
        const totalVelasReales = formattedData.length;
        if (totalVelasReales > 0) {
            const ultimoDato = formattedData[totalVelasReales - 1];
            let ultimoTiempoMs = typeof ultimoDato.time === 'string'
                ? new Date(ultimoDato.time).getTime()
                : ultimoDato.time * 1000;
            const msPorVela = getMsPorTemporalidad(tf);

            for (let i = 1; i <= PERIODOS_FUTUROS; i++) {
                const tiempoFuturoMs = ultimoTiempoMs + (msPorVela * i);
                const timeWhitespace = formatearTiempoPorTF(tiempoFuturoMs, tf);
                formattedData.push({ time: timeWhitespace });
            }

            const precioDisplay = document.getElementById('price-display');
            if (precioDisplay) {
                precioDisplay.innerText = `$ ${ultimoDato.close.toFixed(2)}`;
                precioDisplay.className = `text-xl font-mono font-bold ${ultimoDato.close >= ultimoDato.open ? 'text-green-400' : 'text-red-400'}`;
            }
        }

        window.seriesData = formattedData;
        window.candlestickSeries.setData(formattedData);
        window.chart.priceScale('right').applyOptions({ autoScale: true });

        // Deja visibles las últimas 80 velas reales + 25 períodos futuros de espacio
        setTimeout(() => {
            window.chart.timeScale().setVisibleLogicalRange({
                from: Math.max(0, totalVelasReales - 80),
                to: totalVelasReales + 25
            });
        }, 50);

        console.log(`✅ Gráfico actualizado con éxito para ${window.monedaActual} en temporalidad ${tf} (+${PERIODOS_FUTUROS} períodos futuros)`);

    } catch (error) {
        console.error("❌ Error al conectar con la API:", error);
    }
}

// ==========================================
// 6. GESTIÓN DE CLICS EN EL GRÁFICO (DIBUJOS)
// ==========================================
function resolverTiempoClic(param) {
    const tf = window.temporalidadActual;
    let time = param.time;

    // Si el clic cae en zona futura (whitespace) donde param.time viene undefined,
    // lo calculamos a partir del índice lógico respecto al último dato de seriesData.
    if (!time && window.seriesData && window.seriesData.length > 0) {
        const logicalIdx = window.chart.timeScale().coordinateToLogical(param.point.x);
        if (logicalIdx !== null && logicalIdx !== undefined) {
            const idxRedondeado = Math.round(logicalIdx);
            if (idxRedondeado >= 0 && idxRedondeado < window.seriesData.length) {
                time = window.seriesData[idxRedondeado].time;
            } else {
                const ultimoDato = window.seriesData[window.seriesData.length - 1];
                const ultimoMs = typeof ultimoDato.time === 'string'
                    ? new Date(ultimoDato.time).getTime()
                    : ultimoDato.time * 1000;
                const deltaBarras = idxRedondeado - (window.seriesData.length - 1);
                const msCalculado = ultimoMs + (deltaBarras * getMsPorTemporalidad(tf));
                time = formatearTiempoPorTF(msCalculado, tf);
            }
        }
    }

    if (!time) return null;

    if (tf === '1d' || tf === '1w' || tf === '1wk' || tf === '1mo') {
        if (typeof time !== 'string') {
            time = new Date(time * 1000).toISOString().split('T')[0];
        }
    } else {
        if (typeof time === 'string') {
            time = Math.floor(new Date(time).getTime() / 1000);
        }
    }

    return time;
}

window.chart.subscribeClick((param) => {
    if (!param.point) return;
    const price = window.candlestickSeries.coordinateToPrice(param.point.y);
    const time = resolverTiempoClic(param);
    if (!time || price === null) return;

    // Lógica para Líneas de Tendencia
    if (window.modoDibujo === 'LINE') {
        window.puntosPendientes.push({ time, price });

        if (window.puntosPendientes.length === 1) {
            window.lineaTemporal = window.crearLineaDiv(
                window.puntosPendientes[0],
                { time, price },
                true,
                '#FFD700'
            );
        } else if (window.puntosPendientes.length === 2) {
            const p1 = window.puntosPendientes[0];
            const p2 = { time, price };

            const nuevaLinea = window.crearLineaDiv(p1, p2, false, '#FFD700');
            window.trendLines.push(nuevaLinea);

            if (typeof guardarLineaBD === 'function') {
                guardarLineaBD(p1, p2, 'trendline', '#FFD700');
            }

            window.desactivarModoDibujo();
        }
        return;
    }

    // Lógica Rectángulos
    if (window.modoDibujoRectangulo === true) {
        window.puntosRectangulo.push({ time, price });
        if (window.puntosRectangulo.length === 1) {
            window.rectanguloTemporal = window.crearRectanguloDiv(window.puntosRectangulo[0], { time, price }, true);
        } else if (window.puntosRectangulo.length === 2) {
            const nuevoRect = window.crearRectanguloDiv(window.puntosRectangulo[0], window.puntosRectangulo[1], false);
            window.rectangles.push(nuevoRect);
            window.desactivarModoRectangulo();
        }
        return;
    }

    // Lógica Horizontal
    if (window.modoDibujoHorizontal === true) {
        const nuevaLineaH = window.crearLineaHorizontalDiv(price);
        window.horizontalLines.push(nuevaLineaH);
        window.desactivarModoHorizontal();
        return;
    }
});

// ==========================================
// 7. SINCRONIZACIÓN DE ZOOM Y MOVIMIENTO
// ==========================================
window.renderPending = false;
window.chart.timeScale().subscribeVisibleTimeRangeChange(() => {
    if (window.renderPending) return;
    window.renderPending = true;

    requestAnimationFrame(() => {
        if (window.trendLines && Array.isArray(window.trendLines)) {
            window.trendLines.forEach(linea => {
                if (linea && typeof linea.actualizar === 'function') {
                    linea.actualizar();
                }
            });
        }
        window.horizontalLines?.forEach(l => l?.actualizar?.());
        window.rectangles?.forEach(r => r?.actualizar?.());

        if (window.riesgosGuardados && Array.isArray(window.riesgosGuardados)) {
            window.riesgosGuardados.forEach(riesgo => {
                if (riesgo && typeof riesgo.actualizar === 'function') {
                    riesgo.actualizar();
                }
            });
        }

        window.renderPending = false;
    });
});

// ==========================================
// 8. CAMBIO DE MONEDA Y TEMPORALIDAD
// ==========================================
function cambiarMoneda(simbolo) {
    window.monedaActual = simbolo;
    actualizarMarcaDeAgua();

    const header = document.getElementById('current-symbol');
    if (header) header.innerText = simbolo;

    document.querySelectorAll('.asset-row').forEach(row => {
        row.classList.remove('active-asset');
        if(row.getAttribute('data-symbol') === simbolo) {
            row.classList.add('active-asset');
        }
    });

    if (typeof limpiarTodo === 'function') limpiarTodo();
    cargarGrafica();
}

function cambiarTF(tf, elementoSeleccionado) {
    window.temporalidadActual = tf;
    document.querySelectorAll('.tf-btn').forEach(btn => btn.classList.remove('active'));
    elementoSeleccionado.classList.add('active');

    limpiarTodo();
    actualizarMarcaDeAgua();
    cargarGrafica();
}

function asegurarDrawingLayer() {
    let layer = document.getElementById('drawing-layer');
    if (!layer) {
        const chartContainer = document.querySelector('.chart-container');
        layer = document.createElement('div');
        layer.id = 'drawing-layer';
        Object.assign(layer.style, {
            position: 'absolute', top: '0', left: '0', width: '100%', height: '100%',
            pointerEvents: 'none', zIndex: '50', overflow: 'hidden'
        });
        chartContainer.style.position = 'relative';
        chartContainer.appendChild(layer);
    }
    return layer;
}

document.addEventListener('DOMContentLoaded', function() {
    asegurarDrawingLayer();
});

window.limpiarTodo = function() {
    // 1. Fibonacci y líneas de tendencia
    if (typeof window.limpiarFibo === 'function') {
        window.limpiarFibo();
    }
    if (typeof window.limpiarLineasTendencia === 'function') {
        window.limpiarLineasTendencia();
    }

    // 2. Rectángulos (nativos y/o DOM)
    if (typeof window.limpiarRectangulos === 'function') {
        window.limpiarRectangulos();
    } else if (Array.isArray(window.rectangles)) {
        window.rectangles.forEach(r => {
            if (!r) return;
            if (typeof r.destruir === 'function') {
                r.destruir();
            } else {
                [
                    r.div, r.label,
                    r.nodoSupIzq, r.nodoSupDer, r.nodoInfIzq, r.nodoInfDer,
                    r.nodoIzq, r.nodoDer, r.nodoSup, r.nodoInf,
                    r.nodo1, r.nodo2, r.nodoLat1, r.nodoLat2
                ].forEach(el => {
                    if (el && typeof el.remove === 'function') el.remove();
                });
                if (Array.isArray(r.series) && window.chart) {
                    r.series.forEach(s => {
                        try { window.chart.removeSeries(s); } catch (_) {}
                    });
                }
            }
        });
        window.rectangles = [];
    }
    if (window.rectanguloTemporal) {
        if (typeof window.rectanguloTemporal.destruir === 'function') {
            window.rectanguloTemporal.destruir();
        } else if (window.rectanguloTemporal.div) {
            window.rectanguloTemporal.div.remove();
        }
        window.rectanguloTemporal = null;
    }

    // 3. Rutas
    if (window.rutaActual) {
        if (window.rutaActual.lineaTemporalDiv) {
            window.rutaActual.lineaTemporalDiv.remove();
        }
        if (typeof window.rutaActual.destruir === 'function') {
            window.rutaActual.destruir();
        }
        window.rutaActual = null;
    }
    window.modoDibujoRuta = false;
    if (Array.isArray(window.rutasGuardadas)) {
        window.rutasGuardadas.forEach(ruta => {
            if (ruta && typeof ruta.destruir === 'function') {
                ruta.destruir();
            }
        });
        window.rutasGuardadas = [];
    }

    // 4. Reglas
    if (typeof window.limpiarRegla === 'function') {
        window.limpiarRegla();
    } else if (Array.isArray(window.reglasGuardadas)) {
        window.reglasGuardadas.forEach(regla => {
            if (!regla) return;
            if (typeof regla.destruir === 'function') {
                regla.destruir();
            } else {
                [regla.div, regla.nodo1, regla.nodo2, regla.nodoLat1, regla.nodoLat2].forEach(el => {
                    if (el && typeof el.remove === 'function') el.remove();
                });
            }
        });
        window.reglasGuardadas = [];
    }

    // 5. Indicadores activos (ADX, Bollinger, Triple SMA/EMA)
    if (typeof window.desactivarADX === 'function') {
        window.desactivarADX();
    }
    if (typeof window.desactivarBB === 'function') {
        window.desactivarBB();
    }
    if (typeof window.desactivarEMA === 'function') {
        window.desactivarEMA();
    }

    // 6. Limpiar menús/paletas abiertos y restaurar cursor/escalas
    [
        'menu-contextual-linea', 'paleta-colores-linea',
        'menu-contextual-ruta', 'paleta-colores-ruta',
        'menu-contextual-rect', 'paleta-colores-rect',
        'submenu-texto-rect', 'submenu-rapidos-rect'
    ].forEach(id => document.getElementById(id)?.remove());

    const chartEl = document.getElementById('chart');
    if (chartEl) chartEl.style.cursor = 'default';

    if (window.chart) {
        window.chart.applyOptions({
            handleScroll: true,
            handleScale: true,
            rightPriceScale: {
                visible: true,
                borderColor: '#485c7b',
                autoScale: true,
                scaleMargins: { top: 0.1, bottom: 0.1 }
            },
            leftPriceScale: {
                visible: false
            }
        });
    }

    console.log("🧹 Gráfico limpiado por completo.");
};

// ==========================================
// 9. MARCA DE AGUA
// ==========================================
function actualizarMarcaDeAgua() {
    const chartContainer = document.querySelector('.chart-container');
    if (!chartContainer) return;

    let watermark = document.getElementById('chart-watermark');
    if (!watermark) {
        watermark = document.createElement('div');
        watermark.id = 'chart-watermark';
        Object.assign(watermark.style, {
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            zIndex: '5',
            opacity: '0.07',
            fontFamily: 'sans-serif',
            userSelect: 'none',
            textAlign: 'center'
        });
        chartContainer.appendChild(watermark);
    }

    const simbolo = window.monedaActual || '';
    const tf = (window.temporalidadActual || '').toUpperCase();

    watermark.innerHTML = `
        <h1 style="font-size: 80px; font-weight: bold; color: #ffffff; margin: 0; line-height: 1;">${simbolo}</h1>
        <p style="font-size: 32px; font-weight: 600; color: #ffffff; margin: 10px 0 0 0;">${tf}</p>
    `;
}

// Ejecutar al cargar el DOM
document.addEventListener('DOMContentLoaded', function() {
    actualizarMarcaDeAgua();
});

// Y también ejecutarla en la carga inicial (junto a cargarGrafica())
actualizarMarcaDeAgua();

// ==========================================
// 10. WEBSOCKET DE BINANCE PARA PRECIOS EN VIVO
// ==========================================
// ==========================================
// 10. PRECIOS MANTENIENDO NOMBRES TAL CUAL
// ==========================================
(function iniciarPreciosWatchlist() {
    const API_LOCAL = 'http://169.58.224.115:7500';
    const assetRows = document.querySelectorAll('.watchlist .asset-row');

    // Mapeo explícito: "nombre tal cual en cambiarMoneda / data-symbol" -> "símbolo real en Binance"
    const MAPA_BINANCE = {
        'AAPLB/USDT': 'AAPLBUSDT',
        'TSLAB/USDT': 'TSLABUSDT',
        'NVDAB/USDT': 'NVDABUSDT',
        'MSFTB/USDT': 'MSFTBUSDT',
        'AMZNB/USDT': 'AMZNBUSDT',
        'GOOGLB/USDT': 'GOOGLBUSDT',
        'METAB/USDT': 'METABUSDT',
        'NFLXB/USDT': 'NFLXBUSDT',
        'COINB/USDT': 'COINBUSDT',
        'AMDB/USDT': 'AMDBUSDT',
        'IBMB/USDT': 'IBMBUSDT',
        'DELLB/USDT': 'DELLBUSDT',
        'ORCLB/USDT': 'ORCLBUSDT',
        'SPYB/USDT': 'SPYBUSDT',
        'QQQB/USDT': 'QQQBUSDT',
        'PYPLB/USDT': 'PYPLBUSDT',
        'HOODB/USDT': 'HOODBUSDT',
    };

    const binanceToOriginal = {}; // 'aaplbusdt' -> [ { raw, span } ]
    const filasLocales = [];      // filas que no están en Binance -> fallback a /api/velas

    function obtenerNombreTalCual(row) {
        const attr = row.getAttribute('data-symbol');
        if (attr && attr.trim()) return attr.trim();
        const onclick = row.getAttribute('onclick') || '';
        const m = onclick.match(/cambiarMoneda\(['"]([^'"]+)['"]\)/i);
        return m ? m[1].trim() : '';
    }

    function pintarEnSpan(span, valor) {
        if (!span) return;
        const num = parseFloat(valor);
        if (!Number.isFinite(num)) return;
        span.textContent = num.toFixed(2);
        span.style.color = '#0ecb81';
        setTimeout(() => { span.style.color = ''; }, 300);
    }

    assetRows.forEach(row => {
        const rawSymbol = obtenerNombreTalCual(row);
        const span = row.querySelector('.price-val');
        if (!rawSymbol || !span) return;

        const parBinance = MAPA_BINANCE[rawSymbol];
        if (parBinance) {
            const key = parBinance.toLowerCase();
            if (!binanceToOriginal[key]) binanceToOriginal[key] = [];
            binanceToOriginal[key].push({ raw: rawSymbol, span });
        } else {
            filasLocales.push({ raw: rawSymbol, span });
        }
    });

    // 1) Consulta REST inicial a Binance para los mapeados
    const paresBinance = Object.keys(binanceToOriginal);
    if (paresBinance.length > 0) {
        const param = encodeURIComponent(JSON.stringify(paresBinance.map(p => p.toUpperCase())));
        fetch(`https://api.binance.com/api/v3/ticker/price?symbols=${param}`)
            .then(r => (r.ok ? r.json() : []))
            .then(lista => {
                if (!Array.isArray(lista)) return;
                lista.forEach(item => {
                    const targets = binanceToOriginal[item.symbol.toLowerCase()];
                    if (targets) {
                        targets.forEach(t => pintarEnSpan(t.span, item.price));
                    }
                });
            })
            .catch(() => {});

        // 2) WebSocket en vivo de Binance
        const streams = paresBinance.map(p => `${p}@ticker`).join('/');
        function conectarWS() {
            const ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
            ws.onmessage = (ev) => {
                try {
                    const msg = JSON.parse(ev.data);
                    const d = msg && msg.data;
                    if (!d || !d.s || d.c === undefined) return;
                    const targets = binanceToOriginal[d.s.toLowerCase()];
                    if (targets) {
                        targets.forEach(t => pintarEnSpan(t.span, d.c));
                    }
                } catch (_) {}
            };
            ws.onclose = () => setTimeout(conectarWS, 5000);
        }
        conectarWS();
    }

    // 3) Fallback a tu API local (/api/velas) usando el nombre tal cual para los que no están en Binance
    filasLocales.forEach(({ raw, span }) => {
        const url = `${API_LOCAL}/api/velas?simbolo=${encodeURIComponent(raw)}&tf=${encodeURIComponent(window.temporalidadActual || '1d')}`;
        fetch(url)
            .then(r => (r.ok ? r.json() : null))
            .then(json => {
                const velas = json && json.data;
                if (Array.isArray(velas) && velas.length > 0) {
                    const ultima = velas[velas.length - 1];
                    if (ultima && ultima.close !== undefined) {
                        pintarEnSpan(span, ultima.close);
                    }
                }
            })
            .catch(() => {});
    });
})();


// Carga inicial al abrir la página
cargarGrafica();