console.log("🎯 [System] risk.js versión interactiva y móvil cargada con opción de borrar");

window.modoDibujoRiesgo = false;
window.riesgosGuardados = [];
window.riesgoActual = null;

window.activarModoRiesgo = function() {
    window.modoDibujoRiesgo = true;
    const chartContainer = document.getElementById('chart');
    if (chartContainer) chartContainer.style.cursor = 'crosshair';
};

window.desactivarModoRiesgo = function() {
    window.modoDibujoRiesgo = false;
    const chartContainer = document.getElementById('chart');
    if (chartContainer) chartContainer.style.cursor = 'default';
};

// ============================================
// MENÚ CONTEXTUAL PARA RIESGO
// ============================================
window.mostrarMenuContextualRiesgo = function(e, tool) {
    e.preventDefault();
    e.stopPropagation();

    const menuExistente = document.getElementById('menu-contextual-risk');
    if (menuExistente) menuExistente.remove();

    const menu = document.createElement('div');
    menu.id = 'menu-contextual-risk';
    Object.assign(menu.style, {
        position: 'fixed',
        left: Math.min(e.clientX, window.innerWidth - 160) + 'px',
        top: Math.min(e.clientY, window.innerHeight - 80) + 'px',
        backgroundColor: '#1c2030', border: '1px solid #3c4257', borderRadius: '8px',
        padding: '6px 0', zIndex: '10001', minWidth: '150px', boxShadow: '0 8px 24px rgba(0,0,0,0.6)'
    });

    const itemEliminar = document.createElement('div');
    itemEliminar.textContent = '🗑️ Eliminar';
    Object.assign(itemEliminar.style, {
        padding: '10px 16px', color: '#ff6b6b', cursor: 'pointer', fontSize: '13px', fontFamily: 'sans-serif', transition: 'background 0.2s'
    });
    itemEliminar.onmouseover = () => { itemEliminar.style.backgroundColor = '#2c3247'; };
    itemEliminar.onmouseout = () => { itemEliminar.style.backgroundColor = 'transparent'; };

    itemEliminar.onclick = (evt) => {
        evt.stopPropagation();
        tool.destruir();
        const index = window.riesgosGuardados.findIndex(r => r.id === tool.id);
        if (index !== -1) {
            window.riesgosGuardados.splice(index, 1);
        }
        menu.remove();
    };

    menu.appendChild(itemEliminar);
    document.body.appendChild(menu);

    const cerrarMenu = (event) => {
        if (!menu.contains(event.target)) {
            menu.remove();
            document.removeEventListener('click', cerrarMenu);
        }
    };
    setTimeout(() => document.addEventListener('click', cerrarMenu), 10);
};

window.crearHerramientaRiesgo = function(entrada) {
    const layer = document.getElementById('drawing-layer');
    if (!layer) return null;

    let tool = {
        id: Date.now() + Math.random(),
        time: entrada.time,
        priceEntry: entrada.price,
        priceTP: entrada.price * 1.04, 
        priceSL: entrada.price * 0.98, 

        // Elementos DOM
        zonaTP: document.createElement('div'),
        zonaSL: document.createElement('div'),
        lineaEntry: document.createElement('div'),
        nodoTP: document.createElement('div'),
        nodoSL: document.createElement('div'),
        nodoCentro: document.createElement('div'),
        etiqueta: document.createElement('div'),

        init: function() {
            [this.zonaTP, this.zonaSL, this.lineaEntry, this.nodoTP, this.nodoSL, this.nodoCentro, this.etiqueta].forEach(el => {
                el.style.position = 'absolute';
                layer.appendChild(el);
            });

            // Estilos de zonas
            Object.assign(this.zonaTP.style, {
                backgroundColor: 'rgba(8, 153, 129, 0.2)',
                borderTop: '2px solid rgb(8, 153, 129)',
                borderRight: '1px solid rgb(8, 153, 129)',
                borderLeft: '1px solid rgb(8, 153, 129)',
                pointerEvents: 'none'
            });

            Object.assign(this.zonaSL.style, {
                backgroundColor: 'rgba(242, 54, 69, 0.2)',
                borderBottom: '2px solid rgb(242, 54, 69)',
                borderRight: '1px solid rgb(242, 54, 69)',
                borderLeft: '1px solid rgb(242, 54, 69)',
                pointerEvents: 'none'
            });

            Object.assign(this.lineaEntry.style, {
                borderBottom: '2px solid #787b86',
                pointerEvents: 'none'
            });

            // Estilos de Nodos
            const estiloNodo = {
                width: '12px', height: '12px', backgroundColor: '#fff', borderRadius: '50%',
                transform: 'translate(-50%, -50%)', cursor: 'ns-resize', pointerEvents: 'auto', zIndex: '1000'
            };
            
            Object.assign(this.nodoTP.style, estiloNodo);
            this.nodoTP.style.border = '2px solid rgb(8, 153, 129)';

            Object.assign(this.nodoSL.style, estiloNodo);
            this.nodoSL.style.border = '2px solid rgb(242, 54, 69)';

            // Estilo Nodo Central
            Object.assign(this.nodoCentro.style, estiloNodo);
            this.nodoCentro.style.border = '2px solid #787b86';
            this.nodoCentro.style.cursor = 'move';

            // Etiqueta
            Object.assign(this.etiqueta.style, {
                backgroundColor: 'rgba(28, 32, 48, 0.9)', color: '#fff', padding: '6px 10px',
                borderRadius: '4px', fontSize: '11px', fontFamily: 'sans-serif',
                pointerEvents: 'none', zIndex: '1001', border: '1px solid #363a45',
                minWidth: '120px', boxShadow: '0 4px 6px rgba(0,0,0,0.3)'
            });

            // --- EVENTOS DE ARRASTRE ---
            this.nodoTP.onmousedown = (e) => { e.stopPropagation(); iniciarArrastreRiesgo(this, 'tp', () => this.actualizar()); };
            this.nodoSL.onmousedown = (e) => { e.stopPropagation(); iniciarArrastreRiesgo(this, 'sl', () => this.actualizar()); };
            this.nodoCentro.onmousedown = (e) => { e.stopPropagation(); iniciarArrastreRiesgo(this, 'centro', () => this.actualizar()); };

            // --- MENÚ CONTEXTUAL (CLIC DERECHO EN ELEMENTOS) ---
            const self = this;
            [this.zonaTP, this.zonaSL, this.lineaEntry, this.nodoTP, this.nodoSL, this.nodoCentro, this.etiqueta].forEach(el => {
                el.oncontextmenu = (e) => window.mostrarMenuContextualRiesgo(e, self);
            });

            this.actualizar();
        },

        actualizar: function() {
            if (!window.chart || !window.candlestickSeries) return;

            const x = window.chart.timeScale().timeToCoordinate(this.time);
            const yEntry = window.candlestickSeries.priceToCoordinate(this.priceEntry);
            const yTP = window.candlestickSeries.priceToCoordinate(this.priceTP);
            const ySL = window.candlestickSeries.priceToCoordinate(this.priceSL);

            if (x === null || yEntry === null || yTP === null || ySL === null) {
                [this.zonaTP, this.zonaSL, this.lineaEntry, this.nodoTP, this.nodoSL, this.nodoCentro, this.etiqueta].forEach(el => el.style.display = 'none');
                return;
            } else {
                [this.zonaTP, this.zonaSL, this.lineaEntry, this.nodoTP, this.nodoSL, this.nodoCentro, this.etiqueta].forEach(el => el.style.display = 'block');
            }

            const ancho = 120;
            const offsetIzquierdo = x - (ancho / 2);

            const minTY = Math.min(yEntry, yTP);
            const heightTP = Math.abs(yEntry - yTP);
            Object.assign(this.zonaTP.style, { left: offsetIzquierdo + 'px', top: minTY + 'px', width: ancho + 'px', height: heightTP + 'px' });

            const minSY = Math.min(yEntry, ySL);
            const heightSL = Math.abs(yEntry - ySL);
            Object.assign(this.zonaSL.style, { left: offsetIzquierdo + 'px', top: minSY + 'px', width: ancho + 'px', height: heightSL + 'px' });

            Object.assign(this.lineaEntry.style, { left: offsetIzquierdo + 'px', top: yEntry + 'px', width: ancho + 'px' });

            this.nodoTP.style.left = x + 'px';
            this.nodoTP.style.top = yTP + 'px';

            this.nodoSL.style.left = x + 'px';
            this.nodoSL.style.top = ySL + 'px';

            this.nodoCentro.style.left = x + 'px';
            this.nodoCentro.style.top = yEntry + 'px';

            const riesgo = Math.abs(this.priceEntry - this.priceSL);
            const beneficio = Math.abs(this.priceTP - this.priceEntry);
            const ratio = riesgo > 0 ? (beneficio / riesgo).toFixed(2) : "0";
            const pctTP = ((beneficio / this.priceEntry) * 100).toFixed(2);
            const pctSL = ((riesgo / this.priceEntry) * 100).toFixed(2);

            this.etiqueta.innerHTML = `
                <div style="color: #089981; margin-bottom: 4px; display: flex; justify-content: space-between;">
                    <span>TP:</span> <strong>${this.priceTP.toFixed(2)}</strong> <span>(+${pctTP}%)</span>
                </div>
                <div style="color: #fff; border-top: 1px solid #434651; border-bottom: 1px solid #434651; padding: 4px 0; margin-bottom: 4px; text-align: center;">
                    <span style="font-size:10px; color:#aaa; display:block;">Entrada: ${this.priceEntry.toFixed(2)}</span>
                    <strong style="font-size:13px;">Ratio: ${ratio}</strong>
                </div>
                <div style="color: #f23645; display: flex; justify-content: space-between;">
                    <span>SL:</span> <strong>${this.priceSL.toFixed(2)}</strong> <span>(-${pctSL}%)</span>
                </div>
            `;

            this.etiqueta.style.left = (offsetIzquierdo + ancho + 15) + 'px';
            this.etiqueta.style.top = (yEntry - 35) + 'px';
        },

        destruir: function() {
            [this.zonaTP, this.zonaSL, this.lineaEntry, this.nodoTP, this.nodoSL, this.nodoCentro, this.etiqueta].forEach(el => el.remove());
            const menu = document.getElementById('menu-contextual-risk');
            if (menu) menu.remove();
        }
    };

    tool.init();
    window.riesgosGuardados.push(tool);
    return tool;
};

function iniciarArrastreRiesgo(tool, tipo, callbackActualizar) {
    if (!window.chart) return;
    window.chart.applyOptions({ handleScroll: false, handleScale: false });

    const difTP = tool.priceTP - tool.priceEntry;
    const difSL = tool.priceSL - tool.priceEntry;

    const onMouseMove = (e) => {
        const rect = document.getElementById('chart').getBoundingClientRect();
        const y = e.clientY - rect.top;
        const x = e.clientX - rect.left;
        
        const nuevoPrecio = window.candlestickSeries.coordinateToPrice(y);
        const nuevoTiempo = window.chart.timeScale().coordinateToTime(x);

        if (nuevoPrecio !== null) {
            if (tipo === 'tp') tool.priceTP = nuevoPrecio;
            if (tipo === 'sl') tool.priceSL = nuevoPrecio;
            if (tipo === 'centro') {
                tool.priceEntry = nuevoPrecio;
                tool.priceTP = nuevoPrecio + difTP;
                tool.priceSL = nuevoPrecio + difSL;
                if (nuevoTiempo) tool.time = nuevoTiempo;
            }
            callbackActualizar();
        }
    };

    const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        if (window.chart) {
            window.chart.applyOptions({ handleScroll: true, handleScale: true });
        }
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
}

// ============================================
// ESCUCHADOR DE CLICS EN EL GRÁFICO PARA CREAR RIESGO
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    const chartContainer = document.getElementById('chart');
    if (!chartContainer) return;

    chartContainer.addEventListener('click', (e) => {
        if (!window.modoDibujoRiesgo) return;
        if (!window.chart || !window.candlestickSeries) return;

        const rect = chartContainer.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Convertir coordenadas de pantalla a datos del gráfico (TradingView Lightweight Charts)
        const time = window.chart.timeScale().coordinateToTime(x);
        const price = window.candlestickSeries.coordinateToPrice(y);

        if (time !== null && price !== null) {
            window.crearHerramientaRiesgo({ time, price });
            window.desactivarModoRiesgo(); // Desactiva el modo dibujo tras colocarlo
        }
    });
});