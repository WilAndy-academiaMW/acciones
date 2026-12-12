// ============================================================================
// DELTA FLOW - VERSIÓN DEFINITIVA (BIDS Y ASKS INDEPENDIENTES)
// ============================================================================

let deltaBookInterval = null;
let simboloDeltaBook = 'AAPLBUSDT';

function formatUSD(valor) {
    if (!valor || valor === 0) return '$0';
    const abs = Math.abs(valor);
    if (abs >= 1_000_000_000) return `$${(valor / 1_000_000_000).toFixed(1)}B`;
    if (abs >= 1_000_000) return `$${(valor / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `$${(valor / 1_000).toFixed(1)}k`;
    return `$${valor.toFixed(2)}`;
}

const API_BASE_DELTA = 'http://169.58.224.115:7500';

function generarCandidatosDelta(symbol) {
    const raw = String(symbol || '').trim();
    if (!raw) return ['AAPLB_USDT', 'AAPLBUSDT'];

    const upper = raw.toUpperCase();
    const sinCola = upper.split(':')[0].split('/')[0];
    const base = sinCola.replace(/(?:_?USDT)+$/i, '').replace(/[^A-Z0-9]/g, '');
    const conGuionBajoUsdt = base ? `${base}_USDT` : upper.replace(/[\/:]/g, '_');
    const limpioSinDuplicado = upper.replace(/[_\/:.\-]/g, '').replace(/USDTUSDT$/i, 'USDT');

    return [...new Set([
        conGuionBajoUsdt,
        limpioSinDuplicado,
        upper,
        raw
    ].filter(Boolean))];
}

function parsearTimestampDelta(ts) {
    if (ts === null || ts === undefined || ts === '') return 0;
    if (typeof ts === 'number') return ts < 1e12 ? ts * 1000 : ts;
    const str = String(ts).trim();
    if (/^\d+(\.\d+)?$/.test(str)) {
        const num = Number(str);
        return num < 1e12 ? num * 1000 : num;
    }
    const parsed = Date.parse(str.includes('T') ? str : str.replace(' ', 'T'));
    return Number.isNaN(parsed) ? 0 : parsed;
}

async function actualizarDeltaBook(symbol) {
    if (symbol) simboloDeltaBook = symbol;
    const candidatos = generarCandidatosDelta(simboloDeltaBook);

    for (const cand of candidatos) {
        const url = `${API_BASE_DELTA}/api/delta-flow/${encodeURIComponent(cand)}?_=${Date.now()}`;
        try {
            const response = await fetch(url);
            if (!response.ok) {
                if (response.status === 404) continue;
                continue;
            }

            const responseData = await response.json();
            if (responseData.status === 'success' && Array.isArray(responseData.data) && responseData.data.length > 0) {
                procesarDeltaBook(responseData.data);
                return;
            }
        } catch (error) {
            console.error(`❌ [Delta Flow] Error en fetch (${cand}):`, error);
        }
    }

    dibujarDeltaBookVacio();
}

function procesarDeltaBook(niveles) {
    if (!Array.isArray(niveles) || niveles.length === 0) { dibujarDeltaBookVacio(); return; }

    // Ordenamos por fecha: los más recientes primero
    niveles.sort((a, b) => parsearTimestampDelta(b.timestamp) - parsearTimestampDelta(a.timestamp));
    const nivelesRecientes = niveles.slice(0, 40);

    const precioActual = parseFloat(nivelesRecientes[0].precio) || 0;

    let listaCompras = [];
    let listaVentas = [];

    nivelesRecientes.forEach(n => {
        const tipo = n.tipo ? String(n.tipo).toLowerCase().trim() : '';

        if (tipo === 'bid') {
            listaCompras.push(n);
        } else if (tipo === 'ask') {
            listaVentas.push(n);
        } else {
            const c = parseFloat(n.compras) || 0;
            const v = parseFloat(n.ventas) || 0;
            if (c > v) listaCompras.push(n);
            else if (v > c) listaVentas.push(n);
        }
    });

    const maxVolumen = Math.max(
        ...listaCompras.map(n => parseFloat(n.compras) || 0),
        ...listaVentas.map(n => parseFloat(n.ventas) || 0),
        1
    );

    const totalCompra = listaCompras.reduce((sum, r) => sum + (parseFloat(r.compras) || 0), 0);
    const totalVenta = listaVentas.reduce((sum, r) => sum + (parseFloat(r.ventas) || 0), 0);
    const total = totalCompra + totalVenta;

    const domCompra = total > 0 ? (totalCompra / total) * 100 : 50;
    const domVenta = total > 0 ? (totalVenta / total) * 100 : 50;

    actualizarDominanciaDelta(domCompra, domVenta, precioActual);
    dibujarDosGraficas(listaCompras, listaVentas, maxVolumen, precioActual);
}

function actualizarDominanciaDelta(compra, venta, precioActual) {
    const barra = document.getElementById('dominance-fill-delta');
    if (barra) barra.style.width = `${compra}%`;

    const texto = document.getElementById('dominancia-porcentaje-delta');
    if (texto) texto.innerHTML = `${compra.toFixed(1)}% / ${venta.toFixed(1)}%`;

    const sentimiento = document.getElementById('market-sentiment-delta');
    if (sentimiento) {
        if (compra > 60) { sentimiento.innerHTML = '🟢 FUERTE PRESIÓN COMPRADORA'; sentimiento.style.color = '#00ff88'; }
        else if (venta > 60) { sentimiento.innerHTML = '🔴 FUERTE PRESIÓN VENDEDORA'; sentimiento.style.color = '#ff6b6b'; }
        else { sentimiento.innerHTML = '⚖️ MERCADO EQUILIBRADO'; sentimiento.style.color = '#ffaa00'; }
    }

    const precioElement = document.getElementById('precio-actual-delta');
    if (precioElement && precioActual > 0) precioElement.innerHTML = `💰 $${precioActual.toFixed(2)}`;
}

function dibujarDosGraficas(listaCompras, listaVentas, maxVolumen, precioActual) {
    const container = document.getElementById('delta-lista-unificada');
    if (!container) {
        console.warn("⚠️ No se encontró el div con id 'delta-lista-unificada'");
        return;
    }
    container.innerHTML = '';

    const gridContainer = document.createElement('div');
    gridContainer.style.cssText = `
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 24px;
        width: 100%;
    `;

    const crearGrafica = (titulo, data, isCompra) => {
        const col = document.createElement('div');

        const colorTitulo = isCompra ? '#00ff88' : '#ff6b6b';
        const colorBarra = isCompra ? '#00ff88' : '#ff6b6b';

        col.innerHTML = `
            <div style="text-align: center; color: ${colorTitulo}; font-weight: bold; font-size: 12px; padding-bottom: 8px; border-bottom: 1px solid rgba(255,255,255,0.1); margin-bottom: 12px;">
                ${titulo}
            </div>
        `;

        if (data.length === 0) {
            col.innerHTML += `<div style="color: #666; text-align: center; font-size: 11px; padding: 20px;">Sin datos</div>`;
            return col;
        }

        data.forEach(item => {
            const precio = parseFloat(item.precio) || 0;
            const cant = isCompra ? (parseFloat(item.compras) || 0) : (parseFloat(item.ventas) || 0);

            let fechaStr = '';
            let horaStr = '';
            if (item.timestamp) {
                const partes = String(item.timestamp).trim().split(/[T ]/);
                fechaStr = partes[0] || '';
                horaStr = (partes[1] || '').replace('Z', '');
            }

            const barWidth = (cant / maxVolumen) * 100;

            const row = document.createElement('div');
            row.style.cssText = `
                display: flex;
                align-items: center;
                height: 32px;
                margin-bottom: 2px;
                position: relative;
                font-family: 'Courier New', monospace;
                font-size: 11px;
                ${isCompra ? 'justify-content: flex-end;' : 'justify-content: flex-start;'}
            `;

            if (isCompra) {
                row.innerHTML = `
                    <div style="z-index: 2; display: flex; align-items: center; gap: 8px;">
                        <span style="color: #fff; font-weight: bold; width: 65px; text-align: right;">$${precio.toFixed(2)}</span>
                        <span style="color: ${colorBarra}; width: 65px; text-align: right;">${cant.toFixed(4)}</span>
                        <div style="display: flex; flex-direction: column; width: 80px; font-size: 9px; text-align: right;">
                            <span style="color: #888;">${fechaStr}</span>
                            <span style="color: #aaa; font-weight: bold;">${horaStr}</span>
                        </div>
                    </div>
                    <div style="position: absolute; right: 0; top: 0; bottom: 0; width: ${barWidth}%; background: ${colorBarra}; opacity: 0.2; z-index: 1; border-right: 2px solid ${colorBarra};"></div>
                `;
            } else {
                row.innerHTML = `
                    <div style="position: absolute; left: 0; top: 0; bottom: 0; width: ${barWidth}%; background: ${colorBarra}; opacity: 0.2; z-index: 1; border-left: 2px solid ${colorBarra};"></div>
                    <div style="z-index: 2; display: flex; align-items: center; gap: 8px;">
                        <div style="display: flex; flex-direction: column; width: 80px; font-size: 9px; text-align: left;">
                            <span style="color: #888;">${fechaStr}</span>
                            <span style="color: #aaa; font-weight: bold;">${horaStr}</span>
                        </div>
                        <span style="color: ${colorBarra}; width: 65px; text-align: left;">${cant.toFixed(4)}</span>
                        <span style="color: #fff; font-weight: bold; width: 65px; text-align: left;">$${precio.toFixed(2)}</span>
                    </div>
                `;
            }

            col.appendChild(row);
        });

        return col;
    };

    gridContainer.appendChild(crearGrafica('BIDS (COMPRAS)', listaCompras, true));
    gridContainer.appendChild(crearGrafica('ASKS (VENTAS)', listaVentas, false));

    container.appendChild(gridContainer);
}

function dibujarDeltaBookVacio() {
    const container = document.getElementById('delta-lista-unificada');
    if (container) {
        container.innerHTML = '<div style="color:#666;text-align:center;padding:20px;font-size:12px;">Sin datos o cargando...</div>';
    }
}

window.actualizarDeltaBook = actualizarDeltaBook;

document.addEventListener('DOMContentLoaded', () => {
    const botones = document.querySelectorAll('.asset-btn');
    botones.forEach(btn => {
        btn.addEventListener('click', () => {
            botones.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const symbol = btn.getAttribute('data-symbol');
            if (symbol) actualizarDeltaBook(symbol);
        });
    });

    const activo = document.querySelector('.asset-btn.active');
    const symInicial = activo ? activo.getAttribute('data-symbol') : 'AAPLBUSDT';
    setTimeout(() => actualizarDeltaBook(symInicial), 500);

    if (deltaBookInterval) clearInterval(deltaBookInterval);
    deltaBookInterval = setInterval(() => actualizarDeltaBook(simboloDeltaBook), 30000);
});