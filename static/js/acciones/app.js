document.addEventListener("DOMContentLoaded", () => {
    let priceChart = null;
    let simboloActivo = "AAPLBUSDT";

    async function cargarGrafica(symbol) {
        console.log(`📈 Leyendo velas diarias para: ${symbol}`);

        // Diccionario: data-symbol del botón → nombre base del CSV (sin _1d.csv)
        const diccionarioCsv = {
            'AAPLBUSDT': 'aaplbusdt',
            'TSLABUSDT': 'tslabusdt',
            'NVDABUSDT': 'nvdabusdt',
            'MSFTBUSDT': 'msftbusdt',
            'AMZNBUSDT': 'amznbusdt',
            'GOOGLBUSDT': 'googlbusdt',
            'METABUSDT': 'metabusdt',
            'NFLXBUSDT': 'nflxbusdt',
            'COINBUSDT': 'coinbusdt',
            'AMDBUSDT': 'amdbusdt',
            'SAMSUNG/USDT:USDT': 'samsungusdt:usdt',
            'HK0992/USDT:USDT': 'hk0992usdt:usdt',
            'ADBE/USDT:USDT': 'adbeusdt:usdt',
            'IBMBUSDT': 'ibmbusdt',
            'DELLBUSDT': 'dellbusdt',
            'ORCLBUSDT': 'orclbusdt',
            'SONY/USDT:USDT': 'sonyusdt:usdt',
            'SPYBUSDT': 'spybusdt',
            'QQQBUSDT': 'qqqbusdt',
            'PYPLBUSDT': 'pyplbusdt',
            'HOODBUSDT': 'hoodbusdt',
            'JPM/USDT:USDT': 'jpmusdt:usdt',
            'INTCBUSDT': 'intcbusdt',
            'MSTRBUSDT': 'mstrbusdt',
            'PLTRBUSDT': 'pltrbusdt',
            'BABABUSDT': 'bababusdt',
            'EBAY/USDT:USDT': 'ebayusdt:usdt',
            'KO/USDT:USDT': 'kousdt:usdt',
            'WMT/USDT:USDT': 'wmtusdt:usdt',
            'DIS/USDT:USDT': 'disusdt:usdt'
        };

        const baseNombre = diccionarioCsv[symbol];

        if (!baseNombre) {
            console.error(`❌ No hay mapeo de CSV definido para el símbolo: ${symbol}`);
            return;
        }

        // Línea ~5, dentro del DOMContentLoaded
const API_BASE = 'http://169.58.224.115:7500';

// ...

// Línea ~50, en cargarGrafica
const urlEndpoint = `${API_BASE}/api/csv-velas/${encodeURIComponent(baseNombre)}?_=${Date.now()}`;
        try {
            const res = await fetch(urlEndpoint);
            if (!res.ok) throw new Error(`HTTP ${res.status} al leer velas de ${baseNombre}`);

            const json = await res.json();
            console.log(`📦 [Velas] ${symbol}:`, json);

            const data = json.data || [];
            if (data.length === 0) {
                console.warn(`⚠️ [Velas] Sin datos para ${symbol}`);
                return;
            }

            // Últimas 200 velas
            const ultimas200 = data.slice(-200);

            const labels = [];
            const preciosClose = [];

            ultimas200.forEach(v => {
                const close = parseFloat(v.close);
                if (!isNaN(close)) {
                    labels.push(v.timestamp);
                    preciosClose.push(close);
                }
            });

            if (preciosClose.length === 0) return;

            const precioActual = preciosClose[preciosClose.length - 1];

            // Actualizar textos flotantes
            const titleEl = document.getElementById('chart-title');
            if (titleEl) titleEl.textContent = `📈 ${symbol}`;

            const subtitleEl = document.getElementById('chart-subtitle');
            if (subtitleEl) subtitleEl.textContent = `Actualizado: ${labels[labels.length - 1]}`;

            const precioEl = document.getElementById('precio-flotante');
            if (precioEl) {
                precioEl.textContent = `$${precioActual.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                precioEl.style.color = '#34d399';
            }

            const cambioEl = document.getElementById('cambio-flotante');
            if (cambioEl) {
                cambioEl.textContent = `${preciosClose.length} Velas 1d`;
                cambioEl.className = `change positive`;
            }

            renderizarGraficoLineas(labels, preciosClose, symbol);

        } catch (error) {
            console.error('❌ Error cargando las velas:', error);
        }
    }

    function renderizarGraficoLineas(labels, dataPrecios, symbol) {
        const canvas = document.getElementById('grafica_linea');
        if (!canvas) return;

        if (priceChart) {
            priceChart.data.labels = labels;
            priceChart.data.datasets[0].data = dataPrecios;
            priceChart.data.datasets[0].label = `Cierre 1d (${symbol})`;
            priceChart.update('none');
        } else {
            priceChart = new Chart(canvas, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [{
                        label: `Cierre 1d (${symbol})`,
                        data: dataPrecios,
                        borderColor: '#34d399',
                        borderWidth: 2,
                        pointRadius: 0,
                        tension: 0.1,
                        fill: true,
                        backgroundColor: 'rgba(52, 211, 153, 0.05)'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false }
                    },
                    scales: {
                        x: {
                            ticks: { color: '#888', font: { size: 9 }, maxTicksLimit: 10 },
                            grid: { color: 'rgba(255,255,255,0.03)' }
                        },
                        y: {
                            position: 'right',
                            ticks: { color: '#888', font: { size: 10 } },
                            grid: { color: 'rgba(255,255,255,0.05)' }
                        }
                    }
                }
            });
        }
    }

    // ============================================
    // BOTONES DE ACTIVOS
    // ============================================
    document.querySelectorAll('.asset-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.asset-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');

            const symbol = this.dataset.symbol;
            simboloActivo = symbol;

            cargarGrafica(symbol);

            if (typeof window.actualizarMapaOrdenes === "function") window.actualizarMapaOrdenes(symbol);
            if (typeof window.actualizarMapaCalor === "function") window.actualizarMapaCalor(symbol);
            if (typeof window.actualizarDelta === "function") window.actualizarDelta(symbol);
            if (typeof window.actualizarDeltaBook === "function") window.actualizarDeltaBook(symbol);
            if (typeof window.actualizarRadar === "function") window.actualizarRadar(symbol);
            if (typeof window.actualizarTerminal === "function") window.actualizarTerminal(symbol);
            if (typeof window.actualizarHistogramas === "function") window.actualizarHistogramas(symbol);
            if (typeof window.actualizarLibroOrdenes === "function") window.actualizarLibroOrdenes(symbol);
            if (typeof window.actualizarVelasInteligentes === "function") window.actualizarVelasInteligentes(symbol);
            if (typeof window.actualizarLibroProfundidad === "function") window.actualizarLibroProfundidad(symbol);
           if (typeof window.actualizarMuros === "function") window.actualizarMuros(symbol);
        });
    });

    // ============================================
    // CARGA INICIAL
    // ============================================
    const botonActivoInicial = document.querySelector('.asset-btn.active') || document.querySelector('.asset-btn');
    const symbolInicial = botonActivoInicial ? botonActivoInicial.dataset.symbol : 'AAPLBUSDT';

    if (botonActivoInicial) {
        botonActivoInicial.classList.add('active');
    }

    cargarGrafica(symbolInicial);
    if (typeof window.actualizarLibroProfundidad === "function") {
        window.actualizarLibroProfundidad(symbolInicial);
    }
});