/**
 * Herramienta de Fibonacci - Golden Pocket Profesional con Nodos Movibles y Menú Contextual
 */
function initFibonacciTool() {
    if (!window.chart || !window.candlestickSeries) {
        setTimeout(initFibonacciTool, 100);
        return;
    }

    let fiboToolActive = false;
    let fiboPrimerPunto = null;
    let isFiboDrawingFrame = false;
    let previewSeries = [];

    if (!window.fiboDataList) window.fiboDataList = [];

    const colores = {
        n0: '#ef5350',      // Rojo (Inicio/Final)
        n382: '#90a4ae',    // Gris azulado
        n50: '#4caf50',     // Verde
        n618: '#ffb300',    // ORO (Golden Pocket)
        n786: '#7e57c2',    // Morado
        n100: '#ef5350'     // Rojo
    };

    // Helper para resolver tiempo incluso en zona de whitespace / períodos futuros
    function obtenerTiempoDesdeParam(param) {
        if (param && param.time) {
            const tf = window.temporalidadActual;
            if (tf === '1d' || tf === '1w' || tf === '1wk' || tf === '1mo') {
                return typeof param.time === 'string'
                    ? param.time
                    : new Date(param.time * 1000).toISOString().split('T')[0];
            }
            return typeof param.time === 'string'
                ? Math.floor(new Date(param.time).getTime() / 1000)
                : param.time;
        }

        if (typeof window.resolverTiempoClic === 'function' && param && param.point) {
            return window.resolverTiempoClic(param);
        }

        if (param && param.point && Array.isArray(window.seriesData) && window.seriesData.length > 0) {
            const logicalIdx = window.chart.timeScale().coordinateToLogical(param.point.x);
            if (logicalIdx !== null && logicalIdx !== undefined) {
                const idx = Math.max(0, Math.min(window.seriesData.length - 1, Math.round(logicalIdx)));
                return window.seriesData[idx].time;
            }
        }

        return null;
    }

    function obtenerTiempoDesdeCoordX(x) {
        const timeScale = window.chart.timeScale();
        const t = timeScale.coordinateToTime(x);
        if (t) {
            const tf = window.temporalidadActual;
            if (tf === '1d' || tf === '1w' || tf === '1wk' || tf === '1mo') {
                return typeof t === 'string' ? t : new Date(t * 1000).toISOString().split('T')[0];
            }
            return typeof t === 'string' ? Math.floor(new Date(t).getTime() / 1000) : t;
        }

        if (Array.isArray(window.seriesData) && window.seriesData.length > 0) {
            const logicalIdx = timeScale.coordinateToLogical(x);
            if (logicalIdx !== null && logicalIdx !== undefined) {
                const idx = Math.max(0, Math.min(window.seriesData.length - 1, Math.round(logicalIdx)));
                return window.seriesData[idx].time;
            }
        }
        return null;
    }

    function ordenarPuntosTiempo(p1, p2, valor) {
        const d1 = { time: p1.time, value: valor };
        const d2 = { time: p2.time, value: valor };
        const t1 = typeof d1.time === 'string' ? new Date(d1.time).getTime() : d1.time * 1000;
        const t2 = typeof d2.time === 'string' ? new Date(d2.time).getTime() : d2.time * 1000;
        return t1 <= t2 ? [d1, d2] : [d2, d1];
    }

    window.toggleFiboTool = function() {
        fiboToolActive = !fiboToolActive;
        const btn = document.getElementById('btnFibo');
        if (fiboToolActive) {
            if (btn) {
                btn.classList.remove('bg-gray-800');
                btn.classList.add('bg-yellow-600', 'ring-2', 'ring-yellow-400');
            }
            window.chart.applyOptions({ handleScroll: false, handleScale: false });
            console.log("📏 Fibonacci Activo: Haz clic en el inicio del impulso.");
        } else {
            desactivarFiboTool();
        }
    };

    function desactivarFiboTool() {
        fiboToolActive = false;
        fiboPrimerPunto = null;
        limpiarPrevisualizacion();
        const btn = document.getElementById('btnFibo');
        if (btn) {
            btn.classList.remove('bg-yellow-600', 'ring-2', 'ring-yellow-400');
            if (!btn.className.includes('bg-')) btn.classList.add('bg-gray-800');
        }
        window.chart.applyOptions({ handleScroll: true, handleScale: true });
    }

    function limpiarPrevisualizacion() {
        previewSeries.forEach(s => {
            try { window.chart.removeSeries(s); } catch (e) {}
        });
        previewSeries = [];
    }

    function calcularNivelesDinamicos(p1, p2) {
        const diff = p2 - p1;
        return [
            { ratio: 0, price: p1, label: "0.0%", color: colores.n0 },
            { ratio: 0.382, price: p1 + diff * 0.382, label: "38.2%", color: colores.n382 },
            { ratio: 0.5, price: p1 + diff * 0.5, label: "50.0%", color: colores.n50 },
            { ratio: 0.618, price: p1 + diff * 0.618, label: "61.8% GOLDEN", color: colores.n618, bold: true },
            { ratio: 0.688, price: p1 + diff * 0.688, label: "68.8% GOLDEN", color: colores.n618, bold: true },
            { ratio: 0.786, price: p1 + diff * 0.786, label: "78.6%", color: colores.n786 },
            { ratio: 1, price: p2, label: "100.0%", color: colores.n100 }
        ];
    }

    function actualizarLineasFiboObjeto(fiboObj) {
        const niveles = calcularNivelesDinamicos(fiboObj.p1.price, fiboObj.p2.price);
        niveles.forEach((n, index) => {
            if (fiboObj.series[index]) {
                const data = ordenarPuntosTiempo(fiboObj.p1, fiboObj.p2, n.price);
                fiboObj.series[index].setData(data);
            }
        });
    }

    function actualizarPosicionNodosFibo(fiboObj) {
        const drawingLayer = document.getElementById('drawing-layer') ||
            (typeof asegurarDrawingLayer === 'function' ? asegurarDrawingLayer() : null);
        if (!drawingLayer) return;

        const timeScale = window.chart.timeScale();

        [
            { p: fiboObj.p1, node: fiboObj.nodo1 },
            { p: fiboObj.p2, node: fiboObj.nodo2 }
        ].forEach(item => {
            if (!item.node) return;
            const x = timeScale.timeToCoordinate(item.p.time);
            const y = window.candlestickSeries.priceToCoordinate(item.p.price);

            if (x === null || y === null || Number.isNaN(x) || Number.isNaN(y)) {
                item.node.style.display = 'none';
            } else {
                item.node.style.display = 'block';
                item.node.style.left = `${x}px`;
                item.node.style.top = `${y}px`;
            }
        });
    }

    function crearNodoVisual(fiboObj, esPunto1) {
        const drawingLayer = document.getElementById('drawing-layer') ||
            (typeof asegurarDrawingLayer === 'function' ? asegurarDrawingLayer() : null);
        if (!drawingLayer) return null;

        const nodo = document.createElement('div');
        nodo.className = 'fibo-node';
        Object.assign(nodo.style, {
            position: 'absolute',
            width: '14px',
            height: '14px',
            backgroundColor: '#ffb300',
            border: '2px solid #ffffff',
            borderRadius: '50%',
            transform: 'translate(-7px, -7px)',
            cursor: 'grab',
            zIndex: '70',
            pointerEvents: 'auto',
            boxShadow: '0 0 6px rgba(0,0,0,0.6)'
        });

        drawingLayer.appendChild(nodo);

        let arrastrando = false;

        nodo.addEventListener('mousedown', (e) => {
            if (e.button === 0) {
                e.preventDefault();
                e.stopPropagation();
                arrastrando = true;
                nodo.style.cursor = 'grabbing';
                window.chart.applyOptions({ handleScroll: false, handleScale: false });
            }
        });

        const onMouseMove = (e) => {
            if (!arrastrando) return;
            const rect = drawingLayer.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            const nuevoTiempo = obtenerTiempoDesdeCoordX(mouseX);
            const nuevoPrecio = window.candlestickSeries.coordinateToPrice(mouseY);

            if (nuevoPrecio !== null && !Number.isNaN(nuevoPrecio)) {
                if (esPunto1) {
                    fiboObj.p1.price = nuevoPrecio;
                    if (nuevoTiempo) fiboObj.p1.time = nuevoTiempo;
                } else {
                    fiboObj.p2.price = nuevoPrecio;
                    if (nuevoTiempo) fiboObj.p2.time = nuevoTiempo;
                }
                actualizarLineasFiboObjeto(fiboObj);
                actualizarPosicionNodosFibo(fiboObj);
            }
        };

        const onMouseUp = () => {
            if (arrastrando) {
                arrastrando = false;
                nodo.style.cursor = 'grab';
                if (!fiboToolActive) {
                    window.chart.applyOptions({ handleScroll: true, handleScale: true });
                }
            }
        };

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);

        nodo._cleanup = () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
        };

        nodo.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            mostrarMenuContextualFibo(e.clientX, e.clientY, fiboObj);
        });

        return nodo;
    }

    function mostrarMenuContextualFibo(x, y, fiboObj) {
        document.querySelectorAll('.fibo-context-menu').forEach(m => m.remove());

        const menu = document.createElement('div');
        menu.className = 'fibo-context-menu';
        Object.assign(menu.style, {
            position: 'fixed',
            left: `${x}px`,
            top: `${y}px`,
            backgroundColor: '#1e222d',
            border: '1px solid #485c7b',
            borderRadius: '4px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
            zIndex: '1000',
            padding: '6px 0',
            cursor: 'pointer'
        });

        menu.innerHTML = `<div style="padding: 6px 16px; color: #ef5350; font-size: 13px; font-family: sans-serif; font-weight: bold;" id="del-fibo-btn">🗑️ Borrar Fibonacci</div>`;
        document.body.appendChild(menu);

        menu.querySelector('#del-fibo-btn').onclick = () => {
            fiboObj.series.forEach(s => {
                try { window.chart.removeSeries(s); } catch (e) {}
            });
            if (fiboObj.nodo1) {
                fiboObj.nodo1._cleanup?.();
                fiboObj.nodo1.remove();
            }
            if (fiboObj.nodo2) {
                fiboObj.nodo2._cleanup?.();
                fiboObj.nodo2.remove();
            }
            window.fiboDataList = window.fiboDataList.filter(f => f !== fiboObj);
            menu.remove();
        };

        const cerrarMenu = () => {
            menu.remove();
            window.removeEventListener('click', cerrarMenu);
        };
        setTimeout(() => window.addEventListener('click', cerrarMenu), 10);
    }

    window.chart.subscribeCrosshairMove(param => {
        if (!fiboToolActive || !fiboPrimerPunto || !param.point || isFiboDrawingFrame) return;

        isFiboDrawingFrame = true;
        requestAnimationFrame(() => {
            if (!fiboPrimerPunto || previewSeries.length === 0) {
                isFiboDrawingFrame = false;
                return;
            }

            const precioActual = window.candlestickSeries.coordinateToPrice(param.point.y);
            const tiempoActual = obtenerTiempoDesdeParam(param) || fiboPrimerPunto.time;

            if (precioActual !== null && !Number.isNaN(precioActual)) {
                const niveles = calcularNivelesDinamicos(fiboPrimerPunto.price, precioActual);

                niveles.forEach((n, index) => {
                    if (previewSeries[index]) {
                        const data = ordenarPuntosTiempo(
                            fiboPrimerPunto,
                            { time: tiempoActual, price: precioActual },
                            n.price
                        );
                        previewSeries[index].setData(data);
                    }
                });
            }
            isFiboDrawingFrame = false;
        });
    });

    window.chart.subscribeClick(param => {
        if (!fiboToolActive || !param.point) return;

        const precioClick = window.candlestickSeries.coordinateToPrice(param.point.y);
        const tiempoClick = obtenerTiempoDesdeParam(param);

        if (precioClick === null || Number.isNaN(precioClick) || !tiempoClick) return;

        if (!fiboPrimerPunto) {
            fiboPrimerPunto = { time: tiempoClick, price: precioClick };
            limpiarPrevisualizacion();
            const nivelesBase = calcularNivelesDinamicos(precioClick, precioClick);

            nivelesBase.forEach(n => {
                const s = window.chart.addLineSeries({
                    color: n.color,
                    lineWidth: n.bold ? 3 : 1,
                    lineStyle: 0,
                    lastValueVisible: false,
                    priceLineVisible: false,
                    title: n.label
                });
                s.setData([
                    { time: tiempoClick, value: n.price },
                    { time: tiempoClick, value: n.price }
                ]);
                previewSeries.push(s);
            });
            console.log("📍 Punto inicial fijado. Mueve el mouse al final del impulso.");
        } else {
            const seriesFinales = [...previewSeries];
            const nuevoFiboObj = {
                p1: { ...fiboPrimerPunto },
                p2: { time: tiempoClick, price: precioClick },
                series: seriesFinales,
                nodo1: null,
                nodo2: null
            };

            actualizarLineasFiboObjeto(nuevoFiboObj);
            nuevoFiboObj.nodo1 = crearNodoVisual(nuevoFiboObj, true);
            nuevoFiboObj.nodo2 = crearNodoVisual(nuevoFiboObj, false);

            window.fiboDataList.push(nuevoFiboObj);
            actualizarPosicionNodosFibo(nuevoFiboObj);

            previewSeries = [];
            fiboPrimerPunto = null;

            console.log("✅ Fibonacci completado e interactivo.");
            desactivarFiboTool();
        }
    });

    window.chart.timeScale().subscribeVisibleTimeRangeChange(() => {
        if (window.fiboDataList) {
            window.fiboDataList.forEach(fiboObj => actualizarPosicionNodosFibo(fiboObj));
        }
    });

    window.limpiarFibo = function() {
        console.log("🧹 Limpiando todos los Fibonacci...");

        if (window.fiboDataList && window.fiboDataList.length > 0) {
            window.fiboDataList.forEach(fiboObjeto => {
                if (fiboObjeto.series) {
                    fiboObjeto.series.forEach(s => {
                        try { window.chart.removeSeries(s); } catch (e) {}
                    });
                }
                if (fiboObjeto.nodo1) {
                    fiboObjeto.nodo1._cleanup?.();
                    fiboObjeto.nodo1.remove();
                }
                if (fiboObjeto.nodo2) {
                    fiboObjeto.nodo2._cleanup?.();
                    fiboObjeto.nodo2.remove();
                }
            });
            window.fiboDataList = [];
        }

        limpiarPrevisualizacion();
        fiboPrimerPunto = null;
        fiboToolActive = false;
        window.chart.applyOptions({ handleScroll: true, handleScale: true });

        const btn = document.getElementById('btnFibo');
        if (btn) {
            btn.classList.remove('bg-yellow-600', 'ring-2', 'ring-yellow-400');
            if (!btn.className.includes('bg-')) btn.classList.add('bg-gray-800');
        }

        console.log("✅ Fibonacci reseteado.");
    };
}

initFibonacciTool();