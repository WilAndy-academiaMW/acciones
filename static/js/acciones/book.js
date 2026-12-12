// ============================================================================
// libro_ordenes.js - Libro de órdenes contra la API /api/libro-pesado/
// ============================================================================

const API_BASE = 'http://169.58.224.115:7500';
const LIMITE_POR_LADO_DEFECTO = 6;

let mostrarTodasOrdenesLibro = false;
let ultimoLibroData = null;

function normalizarSimbolo(symbol) {
    let s = String(symbol || '').toUpperCase().trim();
    if (s === 'ABC_A' || s === 'ABC.A') return 'ABC.A';
    return s.replace(/[_\/:.\-]/g, '');
}

function calcularPresionMercado(listaAsks, listaBids) {
    const totalBids = listaBids.reduce((acc, item) => acc + Number(item.cantidad || 0), 0);
    const totalAsks = listaAsks.reduce((acc, item) => acc + Number(item.cantidad || 0), 0);
    const total = totalBids + totalAsks;

    const elPctBids = document.getElementById('porcentaje-bids');
    const elPctAsks = document.getElementById('porcentaje-asks');
    const elBarraBids = document.getElementById('barra-bids');
    const elBarraAsks = document.getElementById('barra-asks');
    const elQuienGana = document.getElementById('quien-gana');

    if (total === 0) {
        if (elPctBids) elPctBids.textContent = '0%';
        if (elPctAsks) elPctAsks.textContent = '0%';
        if (elBarraBids) elBarraBids.style.width = '50%';
        if (elBarraAsks) elBarraAsks.style.width = '50%';
        if (elQuienGana) {
            elQuienGana.textContent = '⚖️ SIN VOLUMEN';
            elQuienGana.style.color = '#94a3b8';
        }
        return;
    }

    const pctBids = Math.round((totalBids / total) * 100);
    const pctAsks = 100 - pctBids;

    if (elPctBids && elPctAsks && elBarraBids && elBarraAsks) {
        elPctBids.textContent = `${pctBids}%`;
        elPctAsks.textContent = `${pctAsks}%`;
        elBarraBids.style.width = `${pctBids}%`;
        elBarraAsks.style.width = `${pctAsks}%`;
    }

    if (elQuienGana) {
        if (pctBids > pctAsks) {
            elQuienGana.textContent = '🟢 COMPRADORES';
            elQuienGana.style.color = '#34d399';
        } else if (pctAsks > pctBids) {
            elQuienGana.textContent = '🔴 VENDEDORES';
            elQuienGana.style.color = '#f87171';
        } else {
            elQuienGana.textContent = '⚖️ EQUILIBRADO';
            elQuienGana.style.color = '#fbbf24';
        }
    }
}

function actualizarBotonLibro(totalAsks, totalBids) {
    const btn = document.getElementById('btn-toggle-libro');
    if (!btn) return;

    const hayMas = totalAsks > LIMITE_POR_LADO_DEFECTO || totalBids > LIMITE_POR_LADO_DEFECTO;
    if (!hayMas) {
        btn.style.display = 'none';
        return;
    }

    btn.style.display = 'inline-flex';
    const extraTotal = Math.max(0, totalAsks - LIMITE_POR_LADO_DEFECTO) + Math.max(0, totalBids - LIMITE_POR_LADO_DEFECTO);
    btn.textContent = mostrarTodasOrdenesLibro
        ? `Ver top ${LIMITE_POR_LADO_DEFECTO}`
        : `Ver todas (+${extraTotal})`;
}

function aplicarModoScroll(contenedorAsks, contenedorBids) {
    if (mostrarTodasOrdenesLibro) {
        contenedorAsks.style.maxHeight = '260px';
        contenedorAsks.style.overflowY = 'auto';
        contenedorBids.style.maxHeight = '260px';
        contenedorBids.style.overflowY = 'auto';
    } else {
        contenedorAsks.style.maxHeight = 'none';
        contenedorAsks.style.overflowY = 'visible';
        contenedorBids.style.maxHeight = 'none';
        contenedorBids.style.overflowY = 'visible';
    }
}

function crearFilaOrden(item, maxCantidad, isAsk) {
    const cantidad = Number(item.cantidad || 0);
    const precio = Number(item.precio || 0);

    const porcentaje = Math.min(Math.max((cantidad / maxCantidad) * 100, 4), 100);
    const opacidad = Math.min(Math.max((cantidad / maxCantidad) * 0.36, 0.08), 0.36);

    const colorRgb = isAsk ? '248, 113, 113' : '52, 211, 153';
    const colorTextoPrecio = isAsk ? '#f87171' : '#34d399';
    const bgFila = isAsk ? 'rgba(248, 113, 113, 0.025)' : 'rgba(52, 211, 153, 0.025)';

    const row = document.createElement('div');
    row.style.cssText = `
        position: relative;
        display: grid;
        grid-template-columns: 1fr 1fr;
        padding: 6px 10px;
        align-items: center;
        font-size: 12px;
        border-radius: 6px;
        background: ${bgFila};
        border: 1px solid rgba(148, 163, 184, 0.05);
        overflow: hidden;
    `;

    const barra = document.createElement('div');
    barra.style.cssText = `
        position: absolute;
        top: 0; right: 0; bottom: 0;
        width: ${porcentaje}%;
        background: rgba(${colorRgb}, ${opacidad});
        z-index: 0;
        pointer-events: none;
        transition: width 0.25s ease;
    `;
    row.appendChild(barra);

    const spanCant = document.createElement('span');
    spanCant.style.cssText = 'color: #cbd5e1; text-align: left; z-index: 1; font-variant-numeric: tabular-nums;';
    spanCant.textContent = cantidad.toLocaleString('es-VE');

    const spanPrec = document.createElement('span');
    spanPrec.style.cssText = `color: ${colorTextoPrecio}; font-weight: 700; text-align: right; z-index: 1; font-variant-numeric: tabular-nums;`;
    spanPrec.textContent = precio.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    row.appendChild(spanCant);
    row.appendChild(spanPrec);
    return row;
}

function renderizarLibroDesdeCache() {
    if (!ultimoLibroData) return;

    const contenedorAsks = document.getElementById('tabla-asks');
    const contenedorBids = document.getElementById('tabla-bids');
    if (!contenedorAsks || !contenedorBids) return;

    aplicarModoScroll(contenedorAsks, contenedorBids);

    const elSimbolo = document.getElementById('libro-simbolo-badge');
    if (elSimbolo && ultimoLibroData.simbolo) {
        elSimbolo.textContent = ultimoLibroData.simbolo;
    }

    const elPrecioCentro = document.getElementById('libro-precio-centro');
    const precioActual = Number(ultimoLibroData.precio_actual || 0);
    if (elPrecioCentro) {
        elPrecioCentro.textContent = precioActual > 0
            ? precioActual.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
            : '--';
    }

    contenedorAsks.innerHTML = '';
    contenedorBids.innerHTML = '';

    const libroOrdenes = ultimoLibroData.top_ordenes_pesadas || {};
    const asksOrdenados = [...(libroOrdenes.asks_ventas || [])].sort(
        (a, b) => Number(b.precio || 0) - Number(a.precio || 0)
    );
    const bidsOrdenados = [...(libroOrdenes.bids_compras || [])].sort(
        (a, b) => Number(b.precio || 0) - Number(a.precio || 0)
    );

    const listaAsks = mostrarTodasOrdenesLibro
        ? asksOrdenados
        : asksOrdenados.slice(0, LIMITE_POR_LADO_DEFECTO);

    const listaBids = mostrarTodasOrdenesLibro
        ? bidsOrdenados
        : bidsOrdenados.slice(0, LIMITE_POR_LADO_DEFECTO);

    calcularPresionMercado(listaAsks, listaBids);
    actualizarBotonLibro(asksOrdenados.length, bidsOrdenados.length);

    const todasLasOrdenes = [...listaAsks, ...listaBids];
    const maxCantidad = Math.max(...todasLasOrdenes.map(i => Number(i.cantidad || 0)), 1);

    if (listaAsks.length > 0) {
        listaAsks.forEach(item => contenedorAsks.appendChild(crearFilaOrden(item, maxCantidad, true)));
    } else {
        contenedorAsks.innerHTML = `<div style="text-align: center; color: #64748b; font-size: 11px; padding: 10px;">Sin órdenes de venta</div>`;
    }

    if (listaBids.length > 0) {
        listaBids.forEach(item => contenedorBids.appendChild(crearFilaOrden(item, maxCantidad, false)));
    } else {
        contenedorBids.innerHTML = `<div style="text-align: center; color: #64748b; font-size: 11px; padding: 10px;">Sin órdenes de compra</div>`;
    }
}

async function actualizarLibroOrdenes(symbol) {
    console.log(`📊 [LIBRO ORDENES] Actualizando tabla para: ${symbol}`);

    const simboloLimpio = normalizarSimbolo(symbol);

    try {
        const url = `${API_BASE}/api/libro-pesado/${encodeURIComponent(simboloLimpio)}?_=${Date.now()}`;
        const res = await fetch(url);

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(`HTTP ${res.status}: ${errData.error || 'No encontrado'}`);
        }

        const data = await res.json();
        ultimoLibroData = data;

        console.log(`✅ ${data.simbolo} | precio=${data.precio_actual} | fuente=${data.fuente || '?'}`);
        renderizarLibroDesdeCache();

    } catch (error) {
        console.error('❌ Error en actualizarLibroOrdenes:', error);
        const contenedorAsks = document.getElementById('tabla-asks');
        const contenedorBids = document.getElementById('tabla-bids');
        const msg = `<div style="text-align: center; color: #f87171; font-size: 11px; padding: 10px;">Error: ${error.message}</div>`;
        if (contenedorAsks) contenedorAsks.innerHTML = msg;
        if (contenedorBids) contenedorBids.innerHTML = msg;
        actualizarBotonLibro(0, 0);
    }
}

window.actualizarLibroOrdenes = actualizarLibroOrdenes;

document.addEventListener("DOMContentLoaded", () => {
    console.log('✅ libro_ordenes.js cargado');

    const btnToggle = document.getElementById('btn-toggle-libro');
    if (btnToggle) {
        btnToggle.addEventListener('click', () => {
            mostrarTodasOrdenesLibro = !mostrarTodasOrdenesLibro;
            renderizarLibroDesdeCache();
        });
    }

    if (typeof window.actualizarLibroOrdenes === "function") {
        window.actualizarLibroOrdenes('AAPLBUSDT');
    }
});