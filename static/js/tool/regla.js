console.log("🚀 [System] regla.js cargado (Modo visual con nodos y texto central)");

(function initReglaTool() {
    if (!window.chart || !window.candlestickSeries) {
        setTimeout(initReglaTool, 100);
        return;
    }

    let reglaToolActive = false;
    let reglaPrimerPunto = null;
    let reglaTemporal = null;
    let reglaIdCounter = 0;

    if (!window.reglasGuardadas) window.reglasGuardadas = [];

    function formatearTiempoPorTF(t) {
        if (t === null || t === undefined) return null;
        const tf = window.temporalidadActual;
        if (tf === '1d' || tf === '1w' || tf === '1wk' || tf === '1mo') {
            if (typeof t === 'string') return t;
            const ms = typeof t === 'number' ? t * 1000 : new Date(t).getTime();
            return new Date(ms).toISOString().split('T')[0];
        }
        if (typeof t === 'string') {
            return Math.floor(new Date(t).getTime() / 1000);
        }
        return t;
    }

    function obtenerTiempoRegla(param) {
        if (param && param.time) {
            return formatearTiempoPorTF(param.time);
        }
        if (typeof window.resolverTiempoClic === 'function' && param && param.point) {
            const res = window.resolverTiempoClic(param);
            if (res) return formatearTiempoPorTF(res);
        }
        if (param && param.point) {
            return obtenerTiempoDesdeX(param.point.x);
        }
        return null;
    }

    function obtenerTiempoDesdeX(x) {
        if (!window.chart || x === null || x === undefined || !Number.isFinite(x)) return null;

        if (Array.isArray(window.seriesData) && window.seriesData.length > 0) {
            const logicalIdx = window.chart.timeScale().coordinateToLogical(x);
            if (logicalIdx !== null && logicalIdx !== undefined && Number.isFinite(logicalIdx)) {
                const idx = Math.max(0, Math.min(window.seriesData.length - 1, Math.round(logicalIdx)));
                const tIdx = formatearTiempoPorTF(window.seriesData[idx].time);
                if (tIdx !== null) return tIdx;
            }
        }

        const t = window.chart.timeScale().coordinateToTime(x);
        return t !== null && t !== undefined ? formatearTiempoPorTF(t) : null;
    }

    // --- ACTIVAR / DESACTIVAR ---
    window.toggleReglaTool = function() {
        reglaToolActive = !reglaToolActive;
        const btn = document.getElementById('btnRegla');
        const chartEl = document.getElementById('chart');

        if (reglaToolActive) {
            if (btn) btn.classList.replace('bg-gray-800', 'bg-purple-600');
            window.chart.applyOptions({ handleScroll: false, handleScale: false });
            if (chartEl) chartEl.style.cursor = 'crosshair';
            console.log("📏 Regla Avanzada Activa");
        } else {
            window.desactivarReglaTool();
        }
    };

    window.desactivarReglaTool = function() {
        reglaToolActive = false;
        reglaPrimerPunto = null;
        if (reglaTemporal) {
            if (reglaTemporal.destruir) reglaTemporal.destruir();
            else if (reglaTemporal.div) reglaTemporal.div.remove();
            reglaTemporal = null;
        }
        const btn = document.getElementById('btnRegla');
        const chartEl = document.getElementById('chart');
        if (btn) btn.classList.replace('bg-purple-600', 'bg-gray-800');
        window.chart.applyOptions({ handleScroll: true, handleScale: true });
        if (chartEl) chartEl.style.cursor = 'default';
    };

    // --- ESCUCHADOR DE CLICKS EN EL GRÁFICO ---
    window.chart.subscribeClick(param => {
        if (!reglaToolActive || !param.point) return;

        const price = window.candlestickSeries.coordinateToPrice(param.point.y);
        const time = obtenerTiempoRegla(param);

        if (price === null || !Number.isFinite(price) || !time) return;

        if (!reglaPrimerPunto) {
            reglaPrimerPunto = { time, price };
            reglaTemporal = window.crearReglaDiv(
                { ...reglaPrimerPunto },
                { time, price },
                true
            );
        } else {
            const pFinal1 = { ...reglaPrimerPunto };
            const pFinal2 = { time, price };

            if (reglaTemporal && reglaTemporal.destruir) {
                reglaTemporal.destruir();
            }
            reglaTemporal = null;
            reglaPrimerPunto = null;

            const reglaFija = window.crearReglaDiv(pFinal1, pFinal2, false);
            if (reglaFija) {
                window.reglasGuardadas.push(reglaFija);
            }
            window.desactivarReglaTool();
        }
    });

    // --- MOVIMIENTO DEL MOUSE (Tiempo real mientras se dibuja) ---
    document.addEventListener('mousemove', (e) => {
        if (!reglaToolActive || !reglaPrimerPunto || !reglaTemporal) return;

        const chartElement = document.getElementById('chart');
        if (!chartElement) return;
        const rect = chartElement.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (x < 0 || x > rect.width || y < 0 || y > rect.height) return;

        const time = obtenerTiempoDesdeX(x);
        const price = window.candlestickSeries.coordinateToPrice(y);

        if (time && price !== null && Number.isFinite(price)) {
            reglaTemporal.actualizarTemporal({ time, price });
        }
    });

    // --- CREAR ELEMENTO HTML DE LA REGLA ---
    window.crearReglaDiv = function(p1, p2, esTemporal = false, bgBase = 'rgba(168, 85, 247, 0.2)', borderBase = '#a855f7') {
        const layer = document.getElementById('drawing-layer') ||
            (typeof asegurarDrawingLayer === 'function' ? asegurarDrawingLayer() : null);
        if (!layer) return null;

        p1.time = formatearTiempoPorTF(p1.time) ?? p1.time;
        p2.time = formatearTiempoPorTF(p2.time) ?? p2.time;

        const id = ++reglaIdCounter;
        const div = document.createElement('div');

        Object.assign(div.style, {
            position: 'absolute',
            backgroundColor: bgBase,
            border: `1px solid ${borderBase}`,
            pointerEvents: esTemporal ? 'none' : 'auto',
            zIndex: '98',
            cursor: 'move',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            boxSizing: 'border-box'
        });
        layer.appendChild(div);

        const textoPct = document.createElement('div');
        Object.assign(textoPct.style, {
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 'bold',
            fontFamily: 'monospace',
            textShadow: '1px 1px 2px rgba(0,0,0,0.8)',
            pointerEvents: 'none',
            whiteSpace: 'nowrap'
        });
        div.appendChild(textoPct);

        let nodo1, nodo2, nodoLat1, nodoLat2;

        function destruir() {
            [div, nodo1, nodo2, nodoLat1, nodoLat2].forEach(el => {
                if (el && typeof el.remove === 'function') el.remove();
            });
        }

        if (!esTemporal) {
            nodo1 = document.createElement('div');
            nodo2 = document.createElement('div');
            nodoLat1 = document.createElement('div');
            nodoLat2 = document.createElement('div');

            [nodo1, nodo2].forEach(nodo => {
                Object.assign(nodo.style, {
                    width: '11px',
                    height: '11px',
                    backgroundColor: borderBase,
                    borderRadius: '2px',
                    position: 'absolute',
                    cursor: 'nwse-resize',
                    zIndex: '101',
                    transform: 'translate(-50%, -50%)',
                    border: '1px solid #fff',
                    boxSizing: 'border-box'
                });
                layer.appendChild(nodo);
            });

            [nodoLat1, nodoLat2].forEach(nodo => {
                Object.assign(nodo.style, {
                    width: '11px',
                    height: '11px',
                    backgroundColor: borderBase,
                    borderRadius: '50%',
                    position: 'absolute',
                    cursor: 'ew-resize',
                    zIndex: '101',
                    transform: 'translate(-50%, -50%)',
                    border: '1px solid #fff',
                    boxSizing: 'border-box'
                });
                layer.appendChild(nodo);
            });

            nodo1.onmousedown = (e) => iniciarArrastreRegla(e, p1, 'AMBOS', actualizar);
            nodo2.onmousedown = (e) => iniciarArrastreRegla(e, p2, 'AMBOS', actualizar);
            nodoLat1.onmousedown = (e) => iniciarArrastreRegla(e, p1, 'TIEMPO', actualizar);
            nodoLat2.onmousedown = (e) => iniciarArrastreRegla(e, p2, 'TIEMPO', actualizar);

            div.onmousedown = (e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                window.chart.applyOptions({ handleScroll: false, handleScale: false });

                const startX = e.clientX;
                const startY = e.clientY;
                const x1Base = window.chart.timeScale().timeToCoordinate(p1.time);
                const x2Base = window.chart.timeScale().timeToCoordinate(p2.time);
                const y1Base = window.candlestickSeries.priceToCoordinate(p1.price);
                const y2Base = window.candlestickSeries.priceToCoordinate(p2.price);

                const onMouseMove = (moveEvent) => {
                    const dx = moveEvent.clientX - startX;
                    const dy = moveEvent.clientY - startY;

                    if (x1Base !== null) {
                        const t1 = obtenerTiempoDesdeX(x1Base + dx);
                        if (t1 !== null) p1.time = t1;
                    }
                    if (x2Base !== null) {
                        const t2 = obtenerTiempoDesdeX(x2Base + dx);
                        if (t2 !== null) p2.time = t2;
                    }
                    if (y1Base !== null) {
                        const pr1 = window.candlestickSeries.coordinateToPrice(y1Base + dy);
                        if (pr1 !== null && Number.isFinite(pr1)) p1.price = pr1;
                    }
                    if (y2Base !== null) {
                        const pr2 = window.candlestickSeries.coordinateToPrice(y2Base + dy);
                        if (pr2 !== null && Number.isFinite(pr2)) p2.price = pr2;
                    }
                    actualizar();
                };

                const onMouseUp = () => {
                    document.removeEventListener('mousemove', onMouseMove);
                    document.removeEventListener('mouseup', onMouseUp);
                    window.chart.applyOptions({ handleScroll: true, handleScale: true });
                };
                document.addEventListener('mousemove', onMouseMove);
                document.addEventListener('mouseup', onMouseUp);
            };

            [nodo1, nodo2, nodoLat1, nodoLat2, div].forEach(el => {
                el.oncontextmenu = (e) => {
                    e.preventDefault();
                    if (confirm("¿Eliminar esta medición?")) {
                        destruir();
                        window.reglasGuardadas = window.reglasGuardadas.filter(r => r.id !== id);
                    }
                };
            });
        }

        function actualizar() {
            if (!window.candlestickSeries || !window.chart) return;
            const x1 = window.chart.timeScale().timeToCoordinate(p1.time);
            const y1 = window.candlestickSeries.priceToCoordinate(p1.price);
            const x2 = window.chart.timeScale().timeToCoordinate(p2.time);
            const y2 = window.candlestickSeries.priceToCoordinate(p2.price);

            if (x1 === null || x2 === null || y1 === null || y2 === null) {
                div.style.display = 'none';
                [nodo1, nodo2, nodoLat1, nodoLat2].forEach(n => { if (n) n.style.display = 'none'; });
                return;
            }

            div.style.display = 'flex';
            [nodo1, nodo2, nodoLat1, nodoLat2].forEach(n => { if (n) n.style.display = 'block'; });

            const left = Math.min(x1, x2);
            const top = Math.min(y1, y2);
            const width = Math.abs(x2 - x1);
            const height = Math.abs(y2 - y1);

            Object.assign(div.style, {
                left: left + 'px',
                top: top + 'px',
                width: width + 'px',
                height: height + 'px'
            });

            const diffPrecio = p2.price - p1.price;
            const porcentaje = p1.price ? ((diffPrecio / p1.price) * 100).toFixed(2) : '0.00';
            const signo = diffPrecio >= 0 ? '+' : '';

            textoPct.innerText = `${signo}${porcentaje}%`;

            if (diffPrecio >= 0) {
                div.style.backgroundColor = 'rgba(38, 166, 154, 0.2)';
                div.style.borderColor = '#26a69a';
                textoPct.style.color = '#26a69a';
            } else {
                div.style.backgroundColor = 'rgba(239, 83, 80, 0.2)';
                div.style.borderColor = '#ef5350';
                textoPct.style.color = '#ef5350';
            }

            if (nodo1) {
                nodo1.style.left = x1 + 'px';
                nodo1.style.top = y1 + 'px';
                nodo2.style.left = x2 + 'px';
                nodo2.style.top = y2 + 'px';

                const centroY = top + (height / 2);
                nodoLat1.style.left = x1 + 'px';
                nodoLat1.style.top = centroY + 'px';
                nodoLat2.style.left = x2 + 'px';
                nodoLat2.style.top = centroY + 'px';
            }
        }

        function actualizarTemporal(nuevoP2) {
            p2.time = formatearTiempoPorTF(nuevoP2.time) ?? nuevoP2.time;
            p2.price = nuevoP2.price;
            actualizar();
        }

        actualizar();
        return { div, nodo1, nodo2, nodoLat1, nodoLat2, actualizar, actualizarTemporal, destruir, p1, p2, id };
    };

    function iniciarArrastreRegla(e, puntoAfectado, modo, callbackActualizar) {
        e.preventDefault();
        e.stopPropagation();
        window.chart.applyOptions({ handleScroll: false, handleScale: false });

        const onMouseMove = (event) => {
            const chartEl = document.getElementById('chart');
            if (!chartEl) return;
            const rect = chartEl.getBoundingClientRect();

            if (modo === 'AMBOS') {
                const p = window.candlestickSeries.coordinateToPrice(event.clientY - rect.top);
                if (p !== null && Number.isFinite(p)) puntoAfectado.price = p;
            }

            const t = obtenerTiempoDesdeX(event.clientX - rect.left);
            if (t !== null) puntoAfectado.time = t;

            callbackActualizar();
        };

        const onMouseUp = () => {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            window.chart.applyOptions({ handleScroll: true, handleScale: true });
        };
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    }

    window.limpiarRegla = function() {
        console.log("🧹 Limpiando reglas...");
        if (window.reglasGuardadas && window.reglasGuardadas.length > 0) {
            window.reglasGuardadas.forEach(regla => {
                if (regla.destruir) regla.destruir();
                else {
                    if (regla.div) regla.div.remove();
                    if (regla.nodo1) regla.nodo1.remove();
                    if (regla.nodo2) regla.nodo2.remove();
                    if (regla.nodoLat1) regla.nodoLat1.remove();
                    if (regla.nodoLat2) regla.nodoLat2.remove();
                }
            });
            window.reglasGuardadas = [];
        }

        if (reglaTemporal) {
            if (reglaTemporal.destruir) reglaTemporal.destruir();
            else if (reglaTemporal.div) reglaTemporal.div.remove();
            reglaTemporal = null;
        }

        reglaPrimerPunto = null;

        if (reglaToolActive) {
            window.desactivarReglaTool();
        }
        console.log("✅ Reglas eliminadas");
    };
})();