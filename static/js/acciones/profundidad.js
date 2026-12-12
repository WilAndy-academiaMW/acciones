// ============================================================================
// LIQUIDITY HEATMAP / MUROS PERSISTENTES
// ============================================================================

let murosInterval = null;
let simboloMuros = 'AAPLBUSDT';
const API_BASE_MUROS = 'http://169.58.224.115:7500';

const NIVELES_COMPACTO_POR_LADO = 5;
const NIVELES_EXPANDIDO_POR_LADO = 15;
const VENTANA_HORAS_ATRAS = 12;

let mostrarExpandidoMuros = false;
let ultimoDatasetCrudo = null;
let ultimoPrecioActual = 0;

function formatUSD(valor) {
    if (!valor || !Number.isFinite(valor) || valor === 0) return '$0';
    const abs = Math.abs(valor);
    if (abs >= 1_000_000_000) return `$${(valor / 1_000_000_000).toFixed(1)}B`;
    if (abs >= 1_000_000) return `$${(valor / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `$${(valor / 1_000).toFixed(1)}k`;
    return `$${valor.toFixed(2)}`;
}

// Genera variantes limpias sin duplicar USDT
function generarCandidatosSimbolo(symbol) {
    const raw = String(symbol || '').trim();
    if (!raw) return ['AAPLB_USDT', 'AAPLBUSDT'];

    const upper = raw.toUpperCase();
    const sinCola = upper.split(':')[0].split('/')[0];
    const base = sinCola.replace(/(?:_?USDT)+$/i, '').replace(/[^A-Z0-9]/g, '');
    const conGuionBajoUsdt = base ? `${base}_USDT` : upper.replace(/[\/:]/g, '_');

    return [...new Set([
        conGuionBajoUsdt,
        raw,
        upper,
        upper.replace(/[_\/:.\-]/g, '').replace(/USDTUSDT$/i, 'USDT')
    ].filter(Boolean))];
}

async function obtenerPrecioRealBinance(symbol) {
    const candidatos = generarCandidatosSimbolo(symbol)
        .map(s => s.toUpperCase().replace(/[_\/:.\-]/g, '').replace(/USDTUSDT$/i, 'USDT'));

    for (const sym of [...new Set(candidatos)]) {
        // 1. Binance Futures
        try {
            const resF = await fetch(`https://fapi.binance.com/fapi/v1/ticker/price?symbol=${encodeURIComponent(sym)}`);
            if (resF.ok) {
                const dataF = await resF.json();
                const p = Number(dataF.price);
                if (Number.isFinite(p) && p > 0) return p;
            }
        } catch (_) {}

        // 2. Binance Spot
        try {
            const resS = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(sym)}`);
            if (resS.ok) {
                const dataS = await resS.json();
                const p = Number(dataS.price);
                if (Number.isFinite(p) && p > 0) return p;
            }
        } catch (_) {}
    }

    return 0;
}

function parsearFechaUTC(valorHora) {
    if (!valorHora) return null;
    const raw = String(valorHora).trim();
    if (!raw) return null;

    const matchSoloHora = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (matchSoloHora) {
        const hoy = new Date();
        const hh = matchSoloHora[1].padStart(2, '0');
        const mm = matchSoloHora[2].padStart(2, '0');
        const ss = (matchSoloHora[3] || '00').padStart(2, '0');
        const yyyy = hoy.getUTCFullYear();
        const mes = String(hoy.getUTCMonth() + 1).padStart(2, '0');
        const dia = String(hoy.getUTCDate()).padStart(2, '0');
        const d = new Date(`${yyyy}-${mes}-${dia}T${hh}:${mm}:${ss}Z`);
        return Number.isNaN(d.getTime()) ? null : d;
    }

    let normalizada = raw.replace(' ', 'T');
    const tieneZona = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalizada);
    if (!tieneZona) {
        normalizada += 'Z';
    }
    const d = new Date(normalizada);
    return Number.isNaN(d.getTime()) ? null : d;
}

function formatearHoraVenezuelaDesdeDate(fecha, fallbackRaw = '') {
    if (!fecha || Number.isNaN(fecha.getTime())) {
        if (!fallbackRaw) return '--:--:--';
        return fallbackRaw.includes(' ') ? fallbackRaw.split(' ')[1] : fallbackRaw;
    }

    return new Intl.DateTimeFormat('es-VE', {
        timeZone: 'America/Caracas',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    }).format(fecha);
}

function actualizarBotonToggle(totalEnVentana12h) {
    const btn = document.getElementById('btn-toggle-muros');
    if (!btn) return;

    const limiteCompactoTotal = NIVELES_COMPACTO_POR_LADO * 2;
    if (totalEnVentana12h <= limiteCompactoTotal) {
        btn.style.display = 'none';
        return;
    }

    btn.style.display = 'inline-block';
    btn.textContent = mostrarExpandidoMuros
        ? `Ver 5 arriba / 5 abajo`
        : `Ver hasta 15/lado (12h)`;
}

async function fetchMurosConFallback(symbol) {
    const candidatos = generarCandidatosSimbolo(symbol);
    let ultimoError = null;

    for (const cand of candidatos) {
        const url = `${API_BASE_MUROS}/api/muros-persistentes/${encodeURIComponent(cand)}?_=${Date.now()}`;
        try {
            const res = await fetch(url);
            if (res.ok) {
                const json = await res.json();
                return { ok: true, json, usado: cand, url };
            }
            const errBody = await res.text().catch(() => '');
            ultimoError = `HTTP ${res.status} en ${url} -> ${errBody}`;
            if (res.status !== 404) break;
        } catch (err) {
            ultimoError = `Red/CORS en ${url}: ${err.message}`;
        }
    }

    return { ok: false, error: ultimoError };
}

async function actualizarMuros(symbol) {
    if (symbol) simboloMuros = symbol;

    try {
        const [resultadoMuros, precioBinance] = await Promise.all([
            fetchMurosConFallback(simboloMuros),
            obtenerPrecioRealBinance(simboloMuros)
        ]);

        if (!resultadoMuros.ok) {
            console.warn('⚠️ [Liquidity Heatmap] Sin respuesta válida:', resultadoMuros.error);
            dibujarMurosVacio(`Sin datos de muros para ${simboloMuros}`);
            return;
        }

        const responseData = resultadoMuros.json;

        if (responseData.status === 'success' && Array.isArray(responseData.data) && responseData.data.length > 0) {
            const precioFallbackAPI = Number(responseData.precio_actual) || 0;
            const precioReal = precioBinance > 0 ? precioBinance : precioFallbackAPI;

            ultimoDatasetCrudo = responseData.data;
            ultimoPrecioActual = precioReal;
            procesarLiquidityHeatmap(ultimoDatasetCrudo, ultimoPrecioActual);
        } else {
            console.warn('⚠️ [Liquidity Heatmap] Respuesta sin data:', responseData);
            dibujarMurosVacio(`Sin niveles registrados para ${simboloMuros}`);
        }
    } catch (error) {
        console.error('❌ [Liquidity Heatmap] Error:', error);
        dibujarMurosVacio(`Error cargando muros (${simboloMuros})`);
    }
}

function normalizarPolaridadPorLado(nivel, precioActual) {
    const refPrecio = precioActual > 0 ? precioActual : nivel.precio;
    const esZonaVenta = nivel.precio >= refPrecio;
    const magnitudDelta = Math.max(Math.abs(nivel.delta), Math.abs(nivel.bid - nivel.ask), 0);

    if (esZonaVenta) {
        const askEfectivo = Math.max(nivel.ask, magnitudDelta, nivel.bid);
        const deltaVenta = -Math.max(magnitudDelta, askEfectivo);
        const usdVenta = nivel.usd > 0 ? nivel.usd : askEfectivo * nivel.precio;
        return {
            ...nivel,
            esVenta: true,
            bid: 0,
            ask: askEfectivo,
            delta: deltaVenta,
            usd: usdVenta
        };
    } else {
        const bidEfectivo = Math.max(nivel.bid, magnitudDelta, nivel.ask);
        const deltaCompra = Math.max(magnitudDelta, bidEfectivo);
        const usdCompra = nivel.usd > 0 ? nivel.usd : bidEfectivo * nivel.precio;
        return {
            ...nivel,
            esVenta: false,
            bid: bidEfectivo,
            ask: 0,
            delta: deltaCompra,
            usd: usdCompra
        };
    }
}

function seleccionarNivelesPorLado(todosDesc, precioActual, porLado) {
    if (!precioActual || precioActual <= 0) {
        return todosDesc.slice(0, porLado * 2);
    }

    const arriba = todosDesc
        .filter(n => n.precio >= precioActual)
        .slice(-porLado);

    const abajo = todosDesc
        .filter(n => n.precio < precioActual)
        .slice(0, porLado);

    return [...arriba, ...abajo];
}

function procesarLiquidityHeatmap(niveles, precioActual) {
    if (!niveles.length) { dibujarMurosVacio(); return; }

    const headerPrecio = document.getElementById('precio-muros');
    if (headerPrecio && precioActual > 0) {
        headerPrecio.innerHTML = `💰 $${precioActual.toFixed(2)}`;
    }

    const mapaNiveles = new Map();

    for (const item of niveles) {
        const precio = Number(item.precio);
        if (!Number.isFinite(precio) || precio <= 0) continue;

        const key = precio.toFixed(4);
        const bid = Number(item.bid) || 0;
        const ask = Number(item.ask) || 0;
        const usdItem = Number.isFinite(Number(item.usd)) ? Number(item.usd) : (bid + ask) * precio;
        const deltaItem = Number.isFinite(Number(item.delta)) ? Number(item.delta) : (bid - ask);
        const rawHora = item.ultima_vez_visto || '';
        const fechaParsed = parsearFechaUTC(rawHora);

        if (!mapaNiveles.has(key)) {
            mapaNiveles.set(key, {
                precio,
                bid: 0,
                ask: 0,
                usd: 0,
                delta: 0,
                ultimaVezRaw: rawHora,
                fechaUTC: fechaParsed
            });
        }

        const acc = mapaNiveles.get(key);
        acc.bid = Math.max(acc.bid, bid);
        acc.ask = Math.max(acc.ask, ask);
        acc.usd = Math.max(acc.usd, usdItem);
        acc.delta += deltaItem;

        if (fechaParsed && (!acc.fechaUTC || fechaParsed >= acc.fechaUTC)) {
            acc.fechaUTC = fechaParsed;
            acc.ultimaVezRaw = rawHora;
        } else if (!acc.fechaUTC && rawHora) {
            acc.ultimaVezRaw = rawHora;
        }
    }

    let todosNiveles = Array.from(mapaNiveles.values());

    const fechasValidas = todosNiveles
        .map(n => n.fechaUTC)
        .filter(d => d instanceof Date && !Number.isNaN(d.getTime()));

    if (fechasValidas.length > 0) {
        const maxMs = Math.max(...fechasValidas.map(d => d.getTime()));
        const limite12hMs = maxMs - (VENTANA_HORAS_ATRAS * 60 * 60 * 1000);
        todosNiveles = todosNiveles.filter(n => !n.fechaUTC || n.fechaUTC.getTime() >= limite12hMs);
    }

    const todosOrdenados = todosNiveles
        .map(n => normalizarPolaridadPorLado(n, precioActual))
        .sort((a, b) => b.precio - a.precio);

    const totalDisponibles = todosOrdenados.length;
    const porLado = mostrarExpandidoMuros ? NIVELES_EXPANDIDO_POR_LADO : NIVELES_COMPACTO_POR_LADO;
    const listaMostrar = seleccionarNivelesPorLado(todosOrdenados, precioActual, porLado);

    const maxUsd = Math.max(...listaMostrar.map(n => n.usd), 1);
    const avgUsd = listaMostrar.reduce((s, n) => s + n.usd, 0) / Math.max(listaMostrar.length, 1);

    let usdArriba = 0;
    let usdAbajo = 0;
    listaMostrar.forEach(n => {
        if (n.esVenta) usdArriba += n.usd;
        else usdAbajo += n.usd;
    });

    const totalDominancia = usdArriba + usdAbajo;
    const porcSoporte = totalDominancia > 0 ? (usdAbajo / totalDominancia) * 100 : 50;
    const porcResistencia = totalDominancia > 0 ? (usdArriba / totalDominancia) * 100 : 50;

    actualizarBotonToggle(totalDisponibles);

    dibujarLiquidityHeatmap({
        listaMostrar,
        maxUsd,
        avgUsd,
        precioActual,
        porcSoporte,
        porcResistencia
    });
}

function dibujarLiquidityHeatmap(estado) {
    const container = document.getElementById('muros-container');
    if (!container || !estado) return;
    container.innerHTML = '';

    const { listaMostrar, maxUsd, avgUsd, precioActual, porcSoporte, porcResistencia } = estado;

    const resumen = document.createElement('div');
    resumen.style.cssText = `
        display: flex;
        flex-direction: column;
        padding: 8px 10px;
        margin-bottom: 8px;
        background: #0f172a;
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 6px;
        font-family: monospace;
        font-size: 11px;
    `;
    resumen.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:5px;flex-wrap:wrap;">
            <span style="color:#00e676;font-weight:bold;">COMPRAS ABAJO: ${porcSoporte.toFixed(1)}%</span>
            <span style="color:#94a3b8;">MURO ≥ 1.8x PROM (${formatUSD(avgUsd * 1.8)}) · VENTANA 12H</span>
            <span style="color:#ff5252;font-weight:bold;">VENTAS ARRIBA: ${porcResistencia.toFixed(1)}%</span>
        </div>
        <div style="display:flex;width:100%;height:7px;border-radius:4px;overflow:hidden;background:#1e293b;">
            <div style="width:${porcSoporte}%;background:#00e676;"></div>
            <div style="width:${porcResistencia}%;background:#ff5252;"></div>
        </div>
    `;
    container.appendChild(resumen);

    const grid = document.createElement('div');
    grid.style.cssText = `
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-family: 'Courier New', monospace;
        font-size: 12px;
    `;

    let precioInsertado = false;

    listaMostrar.forEach(nivel => {
        if (!precioInsertado && precioActual > 0 && nivel.precio < precioActual) {
            grid.appendChild(crearLineaPrecioActual(precioActual));
            precioInsertado = true;
        }

        const intensidad = Math.min(nivel.usd / maxUsd, 1);
        const esMuroFuerte = nivel.usd >= avgUsd * 1.8;

        const r = nivel.esVenta ? 255 : 0;
        const g = nivel.esVenta ? 82 : 230;
        const b = nivel.esVenta ? 82 : 118;
        const alphaBg = (0.06 + intensidad * 0.25).toFixed(2);
        const alphaBar = (0.28 + intensidad * 0.65).toFixed(2);

        const horaVET = formatearHoraVenezuelaDesdeDate(nivel.fechaUTC, nivel.ultimaVezRaw);
        const deltaSigno = nivel.delta > 0 ? '+' : '';

        const fila = document.createElement('div');
        fila.style.cssText = `
            display: grid;
            grid-template-columns: 84px 80px 84px 104px 1fr 78px;
            gap: 8px;
            align-items: center;
            padding: 6px 8px;
            border-radius: 5px;
            background: rgba(${r}, ${g}, ${b}, ${alphaBg});
            border: ${esMuroFuerte ? `1px solid rgba(${r}, ${g}, ${b}, 0.85)` : '1px solid rgba(255,255,255,0.04)'};
        `;

        fila.innerHTML = `
            <span style="color:#fff;font-weight:bold;">$${nivel.precio.toFixed(2)}</span>
            <span style="color:#eab308;font-weight:bold;">${formatUSD(nivel.usd)}</span>
            <span style="color:rgb(${r},${g},${b});font-weight:bold;">${deltaSigno}${nivel.delta.toFixed(1)}</span>
            <span style="color:#cbd5e1;font-size:11px;">${nivel.bid.toFixed(0)} / ${nivel.ask.toFixed(0)}</span>
            <div style="width:100%;height:10px;background:rgba(15,23,42,0.6);border-radius:4px;overflow:hidden;">
                <div style="width:${(intensidad * 100).toFixed(1)}%;height:100%;background:rgba(${r},${g},${b},${alphaBar});"></div>
            </div>
            <span style="color:${esMuroFuerte ? '#fbbf24' : '#94a3b8'};font-size:11px;text-align:right;font-weight:${esMuroFuerte ? 'bold' : 'normal'};">
                ${esMuroFuerte ? '🧱 ' : ''}${horaVET}
            </span>
        `;

        grid.appendChild(fila);
    });

    if (!precioInsertado && precioActual > 0) {
        grid.appendChild(crearLineaPrecioActual(precioActual));
    }

    container.appendChild(grid);
}

function crearLineaPrecioActual(precioActual) {
    const line = document.createElement('div');
    line.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 4px 10px;
        margin: 2px 0;
        background: rgba(56, 189, 248, 0.14);
        border-top: 1px dashed #38bdf8;
        border-bottom: 1px dashed #38bdf8;
        color: #38bdf8;
        font-weight: bold;
        font-size: 11px;
    `;
    line.innerHTML = `<span>PRECIO ACTUAL (BINANCE)</span><span>$${precioActual.toFixed(2)}</span>`;
    return line;
}

function dibujarMurosVacio(mensaje = 'Sin datos o cargando...') {
    const container = document.getElementById('muros-container');
    if (container) {
        container.innerHTML = `<div style="color:#666;text-align:center;padding:18px;font-size:12px;">${mensaje}</div>`;
    }
    actualizarBotonToggle(0);
}

window.actualizarMuros = actualizarMuros;

document.addEventListener('DOMContentLoaded', () => {
    const btnToggle = document.getElementById('btn-toggle-muros');
    if (btnToggle) {
        btnToggle.addEventListener('click', () => {
            mostrarExpandidoMuros = !mostrarExpandidoMuros;
            if (Array.isArray(ultimoDatasetCrudo) && ultimoDatasetCrudo.length > 0) {
                procesarLiquidityHeatmap(ultimoDatasetCrudo, ultimoPrecioActual);
            } else {
                actualizarMuros(simboloMuros);
            }
        });
    }

    const activo = document.querySelector('.asset-btn.active') || document.querySelector('.asset-btn');
    const symInicial = activo ? (activo.dataset.symbol || activo.getAttribute('data-symbol')) : 'AAPLBUSDT';
    simboloMuros = symInicial || 'AAPLBUSDT';

    setTimeout(() => actualizarMuros(simboloMuros), 300);
    if (murosInterval) clearInterval(murosInterval);
    murosInterval = setInterval(() => actualizarMuros(simboloMuros), 15000);
});