console.log("🚀 [System] rectangulo.js nativo v4 — fondo azul, texto centrado y textos rápidos");

// ============================================
// 1. ESTADO GLOBAL Y CONFIGURACIÓN
// ============================================
window.modoDibujoRectangulo = false;
window.puntosRectangulo = [];
window.rectangles = window.rectangles || [];
window.rectanguloTemporal = null;

// Edita o agrega aquí tus textos rápidos para el menú contextual
const TEXTOS_RAPIDOS_RECT = ['FVG', 'Zona de Demanda','Zona de Oferta','Zona pivote', 'LIQ', 'SOPORTE', 'RESISTENCIA', 'RANGO'];

const PALETA_COLORES_RECT = [
    { bg: 'rgba(0, 94, 246, 0.16)', border: '#3b82f6', label: 'Azul' },
    { bg: 'rgba(38, 166, 154, 0.16)', border: '#26a69a', label: 'Verde' },
    { bg: 'rgba(239, 83, 80, 0.16)',  border: '#ef5350', label: 'Rojo' },
    { bg: 'rgba(255, 215, 0, 0.16)',  border: '#FFD700', label: 'Dorado' },
    { bg: 'rgba(168, 85, 247, 0.16)', border: '#a855f7', label: 'Morado' },
    { bg: 'rgba(236, 72, 153, 0.16)', border: '#ec4899', label: 'Rosa' },
    { bg: 'rgba(34, 197, 94, 0.16)',  border: '#22c55e', label: 'Esmeralda' },
    { bg: 'rgba(251, 146, 60, 0.16)', border: '#fb923c', label: 'Naranja' }
];

function normalizarTiempoRect(time, tf) {
    if (!time) return time;
    if (tf === '1d' || tf === '1w') {
        if (typeof time === 'string') return time;
        const ms = typeof time === 'number' ? time * 1000 : new Date(time).getTime();
        return new Date(ms).toISOString().split('T')[0];
    } else {
        if (typeof time === 'string') {
            return Math.floor(new Date(time).getTime() / 1000);
        }
        return time;
    }
}

function tiempoAEpochMs(t) {
    return typeof t === 'string' ? new Date(t).getTime() : t * 1000;
}

function cerrarMenusRectangulo() {
    document.getElementById('menu-contextual-rect')?.remove();
    document.getElementById('paleta-colores-rect')?.remove();
    document.getElementById('submenu-texto-rect')?.remove();
    document.getElementById('submenu-rapidos-rect')?.remove();
}

// ============================================
// 2. ESCUCHADOR DEL RECTÁNGULO TEMPORAL
// ============================================
document.addEventListener('mousemove', (e) => {
    if (!window.modoDibujoRectangulo || window.puntosRectangulo.length !== 1 || !window.rectanguloTemporal) return;

    const chartEl = document.getElementById('chart');
    if (!chartEl || !window.candlestickSeries || !window.chart) return;

    const rect = chartEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (x < 0 || x > rect.width || y < 0 || y > rect.height) return;

    const time = window.chart.timeScale().coordinateToTime(x);
    const price = window.candlestickSeries.coordinateToPrice(y);

    if (time !== null && price !== null) {
        window.rectanguloTemporal.actualizarTemporal({ time, price });
    }
});

// ============================================
// 3. ACTIVAR / DESACTIVAR MODO
// ============================================
window.activarModoRectangulo = function() {
    window.modoDibujoRectangulo = true;
    window.modoDibujo = false;
    window.modoDibujoHorizontal = false;
    window.puntosRectangulo = [];
    const chartContainer = document.getElementById('chart');
    if (chartContainer) chartContainer.style.cursor = 'crosshair';
};

window.desactivarModoRectangulo = function() {
    window.modoDibujoRectangulo = false;
    window.puntosRectangulo = [];
    if (window.rectanguloTemporal) {
        window.rectanguloTemporal.destruir();
        window.rectanguloTemporal = null;
    }
    const chartContainer = document.getElementById('chart');
    if (chartContainer) chartContainer.style.cursor = 'default';
};

// ============================================
// 4. ELIMINAR / LIMPIAR
// ============================================
window.eliminarRectangulo = function(id) {
    const index = window.rectangles.findIndex(r => r.id === id);
    if (index !== -1) {
        window.rectangles[index].destruir();
        window.rectangles.splice(index, 1);
    }
};

window.limpiarRectangulos = function() {
    if (Array.isArray(window.rectangles)) {
        window.rectangles.forEach(r => r && r.destruir && r.destruir());
        window.rectangles = [];
    }
    cerrarMenusRectangulo();
};

// ============================================
// 5. DUPLICAR
// ============================================
window.duplicarRectangulo = function(id) {
    const r = window.rectangles.find(item => item.id === id);
    if (!r) return;

    const desfasePrecio = r.p1.price * 0.01;
    const p1 = { time: r.p1.time, price: r.p1.price + desfasePrecio };
    const p2 = { time: r.p2.time, price: r.p2.price + desfasePrecio };

    const nuevoRect = window.crearRectanguloDiv(
        p1,
        p2,
        false,
        r.colorBorda || '#3b82f6',
        null,
        r.colorBg || 'rgba(59, 130, 246, 0.16)'
    );

    if (nuevoRect) {
        if (r.texto) nuevoRect.setTexto(r.texto);
        window.rectangles.push(nuevoRect);
    }
};

// ============================================
// 6. MENÚ CONTEXTUAL, COLORES Y TEXTOS RÁPIDOS
// ============================================
window.mostrarMenuContextualRectangulo = function(e, id) {
    e.preventDefault();
    e.stopPropagation();

    cerrarMenusRectangulo();

    const menu = document.createElement('div');
    menu.id = 'menu-contextual-rect';
    Object.assign(menu.style, {
        position: 'fixed',
        left: Math.min(e.clientX, window.innerWidth - 200) + 'px',
        top: Math.min(e.clientY, window.innerHeight - 220) + 'px',
        backgroundColor: '#1c2030',
        border: '1px solid #3c4257',
        borderRadius: '8px',
        padding: '6px 0',
        zIndex: '10001',
        minWidth: '175px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.6)'
    });

    const opciones = [
        { texto: '🎨 Cambiar color', color: '#ffd93d', action: (evt) => window.cambiarColorRectangulo(evt, id) },
        { texto: '✏️ Texto', color: '#60a5fa', action: (evt) => window.abrirSubmenuTextoRectangulo(evt, id) },
        { texto: '📋 Duplicar', color: '#6bcb77', action: () => window.duplicarRectangulo(id) },
        { texto: '🗑️ Eliminar', color: '#ff6b6b', action: () => window.eliminarRectangulo(id) }
    ];

    opciones.forEach(op => {
        const item = document.createElement('div');
        item.textContent = op.texto;
        Object.assign(item.style, {
            padding: '10px 16px',
            color: '#d1d4dc',
            cursor: 'pointer',
            fontSize: '13px',
            fontFamily: 'sans-serif',
            transition: 'background 0.2s'
        });
        item.onmouseover = () => {
            item.style.backgroundColor = '#2c3247';
            item.style.color = op.color;
        };
        item.onmouseout = () => {
            item.style.backgroundColor = 'transparent';
            item.style.color = '#d1d4dc';
        };
        item.onclick = (evt) => {
            evt.stopPropagation();
            op.action(evt);
            if (op.texto === '📋 Duplicar' || op.texto === '🗑️ Eliminar') {
                cerrarMenusRectangulo();
            }
        };
        menu.appendChild(item);
    });

    document.body.appendChild(menu);

    const cerrarMenu = (event) => {
        const contiene = ['menu-contextual-rect', 'paleta-colores-rect', 'submenu-texto-rect', 'submenu-rapidos-rect']
            .some(elId => {
                const el = document.getElementById(elId);
                return el && el.contains(event.target);
            });

        if (!contiene) {
            cerrarMenusRectangulo();
            document.removeEventListener('click', cerrarMenu);
        }
    };
    setTimeout(() => document.addEventListener('click', cerrarMenu), 10);
};

window.abrirSubmenuTextoRectangulo = function(e, id) {
    document.getElementById('paleta-colores-rect')?.remove();
    document.getElementById('submenu-texto-rect')?.remove();
    document.getElementById('submenu-rapidos-rect')?.remove();

    const sub = document.createElement('div');
    sub.id = 'submenu-texto-rect';
    Object.assign(sub.style, {
        position: 'fixed',
        left: Math.min(e.clientX + 16, window.innerWidth - 210) + 'px',
        top: Math.min(e.clientY, window.innerHeight - 170) + 'px',
        backgroundColor: '#1c2030',
        border: '1px solid #3c4257',
        borderRadius: '8px',
        padding: '6px 0',
        zIndex: '10002',
        minWidth: '190px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.6)'
    });

    const items = [
        {
            texto: '⚡ Textos por defecto',
            color: '#ffd93d',
            action: (evt) => window.abrirTextosRapidosRectangulo(evt, id)
        },
        {
            texto: '✍️ Escribir...',
            color: '#60a5fa',
            action: () => {
                const r = window.rectangles.find(item => item.id === id);
                if (!r) return;
                const valor = prompt('Escribe el texto del rectángulo:', r.texto || '');
                if (valor !== null) r.setTexto(valor);
                cerrarMenusRectangulo();
            }
        },
        {
            texto: '❌ Quitar texto',
            color: '#ff6b6b',
            action: () => {
                const r = window.rectangles.find(item => item.id === id);
                if (r) r.setTexto('');
                cerrarMenusRectangulo();
            }
        }
    ];

    items.forEach(op => {
        const item = document.createElement('div');
        item.textContent = op.texto;
        Object.assign(item.style, {
            padding: '10px 16px',
            color: '#d1d4dc',
            cursor: 'pointer',
            fontSize: '13px',
            fontFamily: 'sans-serif',
            transition: 'background 0.2s'
        });
        item.onmouseover = () => {
            item.style.backgroundColor = '#2c3247';
            item.style.color = op.color;
        };
        item.onmouseout = () => {
            item.style.backgroundColor = 'transparent';
            item.style.color = '#d1d4dc';
        };
        item.onclick = (evt) => {
            evt.stopPropagation();
            op.action(evt);
        };
        sub.appendChild(item);
    });

    document.body.appendChild(sub);
};

window.abrirTextosRapidosRectangulo = function(e, id) {
    document.getElementById('submenu-rapidos-rect')?.remove();

    const rapidos = document.createElement('div');
    rapidos.id = 'submenu-rapidos-rect';
    Object.assign(rapidos.style, {
        position: 'fixed',
        left: Math.min(e.clientX + 185, window.innerWidth - 180) + 'px',
        top: Math.min(e.clientY, window.innerHeight - 250) + 'px',
        backgroundColor: '#1c2030',
        border: '1px solid #3c4257',
        borderRadius: '8px',
        padding: '6px 0',
        zIndex: '10003',
        minWidth: '150px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.6)'
    });

    TEXTOS_RAPIDOS_RECT.forEach(preset => {
        const item = document.createElement('div');
        item.textContent = preset;
        Object.assign(item.style, {
            padding: '9px 16px',
            color: '#e2e8f0',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 'bold',
            fontFamily: 'monospace',
            transition: 'background 0.2s'
        });
        item.onmouseover = () => {
            item.style.backgroundColor = '#2c3247';
            item.style.color = '#60a5fa';
        };
        item.onmouseout = () => {
            item.style.backgroundColor = 'transparent';
            item.style.color = '#e2e8f0';
        };
        item.onclick = (evt) => {
            evt.stopPropagation();
            const r = window.rectangles.find(itemRect => itemRect.id === id);
            if (r) r.setTexto(preset);
            cerrarMenusRectangulo();
        };
        rapidos.appendChild(item);
    });

    document.body.appendChild(rapidos);
};

window.cambiarColorRectangulo = function(e, id) {
    const rect = window.rectangles.find(r => r.id === id);
    if (!rect) return;

    document.getElementById('submenu-texto-rect')?.remove();
    document.getElementById('submenu-rapidos-rect')?.remove();
    document.getElementById('paleta-colores-rect')?.remove();

    const paleta = document.createElement('div');
    paleta.id = 'paleta-colores-rect';
    Object.assign(paleta.style, {
        position: 'fixed',
        left: Math.min(e.clientX + 20, window.innerWidth - 165) + 'px',
        top: Math.min(e.clientY, window.innerHeight - 110) + 'px',
        backgroundColor: '#1c2030',
        border: '1px solid #3c4257',
        borderRadius: '8px',
        padding: '10px',
        zIndex: '10002',
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: '8px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
    });

    PALETA_COLORES_RECT.forEach(({ bg, border }) => {
        const btn = document.createElement('div');
        Object.assign(btn.style, {
            width: '28px',
            height: '28px',
            backgroundColor: bg,
            border: `2px solid ${border}`,
            borderRadius: '4px',
            cursor: 'pointer',
            transition: 'transform 0.1s'
        });
        btn.onmouseover = () => btn.style.transform = 'scale(1.1)';
        btn.onmouseout = () => btn.style.transform = 'scale(1)';
        btn.onclick = (evt) => {
            evt.stopPropagation();
            rect.cambiarColor(border, bg);
            cerrarMenusRectangulo();
        };
        paleta.appendChild(btn);
    });

    document.body.appendChild(paleta);
};

// ============================================
// 7. CREAR RECTÁNGULO CON SERIES NATIVAS + FONDO AZUL + TEXTO CENTRADO
// ============================================
window.crearRectanguloDiv = function(
    p1,
    p2,
    esTemporal = false,
    colorBase = '#3b82f6',
    idExistente = null,
    bgBase = 'rgba(59, 130, 246, 0.16)'
) {
    const layer = document.getElementById('drawing-layer');
    if (!layer || !window.chart) return null;

    const tf = window.temporalidadActual;
    p1.time = normalizarTiempoRect(p1.time, tf);
    p2.time = normalizarTiempoRect(p2.time, tf);

    const id = idExistente || (Date.now() + Math.random());

    const optsBorde = {
        color: colorBase,
        lineWidth: 2,
        lineStyle: esTemporal ? 2 : 0,
        lastValueVisible: false,
        priceLineVisible: false,
        crosshairMarkerVisible: false
    };

    const serieSup = window.chart.addLineSeries(optsBorde);
    const serieInf = window.chart.addLineSeries(optsBorde);
    const serieIzq = window.chart.addLineSeries(optsBorde);
    const serieDer = window.chart.addLineSeries(optsBorde);

    // Fondo sombreado (sin pointer-events para no interferir con zoom/paneo ni nodos)
    const fondoDiv = document.createElement('div');
    Object.assign(fondoDiv.style, {
        position: 'absolute',
        backgroundColor: bgBase,
        pointerEvents: 'none',
        zIndex: '97',
        display: 'none',
        boxSizing: 'border-box'
    });
    layer.appendChild(fondoDiv);

    // Texto centrado exactamente en el medio del rectángulo
    const textoDiv = document.createElement('div');
    Object.assign(textoDiv.style, {
        position: 'absolute',
        color: '#ffffff',
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        border: `1px solid ${colorBase}`,
        borderRadius: '4px',
        padding: '2px 8px',
        fontSize: '12px',
        fontWeight: 'bold',
        fontFamily: 'monospace',
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
        transform: 'translate(-50%, -50%)',
        zIndex: '100',
        display: 'none',
        boxShadow: '0 2px 6px rgba(0,0,0,0.45)'
    });
    layer.appendChild(textoDiv);

    let textoActual = '';

    const datosRect = {
        id,
        p1,
        p2,
        colorBorda: colorBase,
        colorBg: bgBase,
        eliminada: false,
        nodo1: null,
        nodo2: null,
        series: [serieSup, serieInf, serieIzq, serieDer],
        get texto() { return textoActual; }
    };

    if (!esTemporal) {
        datosRect.nodo1 = document.createElement('div');
        datosRect.nodo2 = document.createElement('div');

        [datosRect.nodo1, datosRect.nodo2].forEach(nodo => {
            Object.assign(nodo.style, {
                width: '12px',
                height: '12px',
                backgroundColor: colorBase,
                borderRadius: '50%',
                position: 'absolute',
                cursor: 'pointer',
                zIndex: '101',
                transform: 'translate(-50%, -50%)',
                border: '1px solid #ffffff',
                pointerEvents: 'auto'
            });
            layer.appendChild(nodo);
        });

        datosRect.nodo1.onmousedown = (e) => iniciarArrastreRectNativo(e, p1, actualizar, datosRect);
        datosRect.nodo2.onmousedown = (e) => iniciarArrastreRectNativo(e, p2, actualizar, datosRect);

        [datosRect.nodo1, datosRect.nodo2].forEach(el => {
            el.oncontextmenu = (e) => window.mostrarMenuContextualRectangulo(e, id);
        });
    }

    function setTexto(nuevoTexto) {
        textoActual = (nuevoTexto || '').trim();
        if (!textoActual) {
            textoDiv.textContent = '';
            textoDiv.style.display = 'none';
        } else {
            textoDiv.textContent = textoActual;
            actualizar();
        }
    }

    function actualizar() {
        if (datosRect.eliminada || !window.chart || !window.candlestickSeries) return;

        const t1 = normalizarTiempoRect(p1.time, tf);
        const t2 = normalizarTiempoRect(p2.time, tf);
        p1.time = t1;
        p2.time = t2;

        const ms1 = tiempoAEpochMs(t1);
        const ms2 = tiempoAEpochMs(t2);
        const tIzq = ms1 <= ms2 ? t1 : t2;
        const tDer = ms1 <= ms2 ? t2 : t1;

        const priceSup = Math.max(p1.price, p2.price);
        const priceInf = Math.min(p1.price, p2.price);

        serieSup.setData([
            { time: tIzq, value: priceSup },
            { time: tDer, value: priceSup }
        ]);
        serieInf.setData([
            { time: tIzq, value: priceInf },
            { time: tDer, value: priceInf }
        ]);

        if (tIzq === tDer) {
            serieIzq.setData([
                { time: tIzq, value: priceInf },
                { time: tIzq, value: priceSup }
            ]);
            serieDer.setData([]);
        } else {
            serieIzq.setData([
                { time: tIzq, value: priceInf },
                { time: tIzq, value: priceSup }
            ]);
            serieDer.setData([
                { time: tDer, value: priceInf },
                { time: tDer, value: priceSup }
            ]);
        }

        const x1 = window.chart.timeScale().timeToCoordinate(p1.time);
        const y1 = window.candlestickSeries.priceToCoordinate(p1.price);
        const x2 = window.chart.timeScale().timeToCoordinate(p2.time);
        const y2 = window.candlestickSeries.priceToCoordinate(p2.price);

        if (x1 === null || x2 === null || y1 === null || y2 === null) {
            fondoDiv.style.display = 'none';
            textoDiv.style.display = 'none';
            if (datosRect.nodo1) datosRect.nodo1.style.display = 'none';
            if (datosRect.nodo2) datosRect.nodo2.style.display = 'none';
            return;
        }

        const left = Math.min(x1, x2);
        const top = Math.min(y1, y2);
        const width = Math.abs(x2 - x1);
        const height = Math.abs(y2 - y1);

        // Actualizar fondo
        fondoDiv.style.display = 'block';
        fondoDiv.style.left = left + 'px';
        fondoDiv.style.top = top + 'px';
        fondoDiv.style.width = width + 'px';
        fondoDiv.style.height = height + 'px';

        // Actualizar texto exactamente en el centro del rectángulo
        if (textoActual) {
            textoDiv.style.display = 'block';
            textoDiv.style.left = (left + width / 2) + 'px';
            textoDiv.style.top = (top + height / 2) + 'px';
        } else {
            textoDiv.style.display = 'none';
        }

        if (datosRect.nodo1 && datosRect.nodo2) {
            datosRect.nodo1.style.display = 'block';
            datosRect.nodo2.style.display = 'block';
            datosRect.nodo1.style.left = x1 + 'px';
            datosRect.nodo1.style.top = y1 + 'px';
            datosRect.nodo2.style.left = x2 + 'px';
            datosRect.nodo2.style.top = y2 + 'px';
        }
    }

    function actualizarTemporal(nuevoP2) {
        p2 = {
            time: normalizarTiempoRect(nuevoP2.time, tf),
            price: nuevoP2.price
        };
        actualizar();
    }

    datosRect.cambiarColor = function(nuevoColor, nuevoBg = null) {
        this.colorBorda = nuevoColor;
        if (nuevoBg) {
            this.colorBg = nuevoBg;
        } else {
            // Si pasan solo hex, convertimos a rgba suave
            const hex = nuevoColor.replace('#', '');
            if (hex.length === 6) {
                const r = parseInt(hex.slice(0, 2), 16);
                const g = parseInt(hex.slice(2, 4), 16);
                const b = parseInt(hex.slice(4, 6), 16);
                this.colorBg = `rgba(${r}, ${g}, ${b}, 0.16)`;
            }
        }
        fondoDiv.style.backgroundColor = this.colorBg;
        textoDiv.style.borderColor = nuevoColor;
        this.series.forEach(s => {
            try { s.applyOptions({ color: nuevoColor }); } catch (_) {}
        });
        if (this.nodo1) this.nodo1.style.backgroundColor = nuevoColor;
        if (this.nodo2) this.nodo2.style.backgroundColor = nuevoColor;
    };

    datosRect.destruir = function() {
        this.eliminada = true;
        this.series.forEach(s => {
            try { window.chart.removeSeries(s); } catch (_) {}
        });
        this.series = [];
        fondoDiv.remove();
        textoDiv.remove();
        if (this.nodo1) this.nodo1.remove();
        if (this.nodo2) this.nodo2.remove();
    };

    datosRect.setTexto = setTexto;
    datosRect.actualizar = actualizar;
    datosRect.actualizarTemporal = actualizarTemporal;

    actualizar();
    return datosRect;
};

// ============================================
// 8. ARRASTRE DE NODOS (IGUAL A LINEAS.JS)
// ============================================
function iniciarArrastreRectNativo(e, puntoAfectado, callbackActualizar, datosRect) {
    e.preventDefault();
    e.stopPropagation();
    if (!window.chart || !window.candlestickSeries) return;

    window.chart.applyOptions({ handleScroll: false, handleScale: false });

    const onMouseMove = (event) => {
        const chartEl = document.getElementById('chart');
        if (!chartEl) return;
        const rect = chartEl.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        const p = window.candlestickSeries.coordinateToPrice(y);
        const t = window.chart.timeScale().coordinateToTime(x);

        if (p !== null && t !== null) {
            puntoAfectado.price = p;
            puntoAfectado.time = normalizarTiempoRect(t, window.temporalidadActual);
            callbackActualizar();
        }
    };

    const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        window.chart.applyOptions({ handleScroll: true, handleScale: true });
        if (datosRect && typeof datosRect.actualizar === 'function') {
            datosRect.actualizar();
        }
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
}