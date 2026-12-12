// ==========================================
// MAPA DE LIQUIDEZ (LÓGICA COMPLETA Y ROJO PARA LAS MÁS FUERTES)
// ==========================================

window.liquidezActiva = false; 
window.liquidezLines = [];
window.liquidezInterval = null;

const LIQ_CONFIG = {
    lookback: 150,          // Mayor historial para capturar toda la liquidez posible
    minIntensidadPct: 0.10, // Umbral bajo para mostrar toda la liquidez sin descartar los niveles menores
    anchoMaxContenedor: 160 // Ancho máximo del panel lateral derecho en píxeles
};

window.toggleLiquidez = function() {
    window.liquidezActiva = !window.liquidezActiva;
    
    if (window.liquidezActiva) {
        if (!window.seriesData || window.seriesData.length === 0) {
            console.warn("⚠️ No hay datos de velas cargados.");
            window.liquidezActiva = false;
            return;
        }
        dibujarLiquidez(window.seriesData);
    } else {
        limpiarLiquidez();
    }
};

function calcularLiquidezDOM(datos) {
    const validDatos = datos.filter(d => d.close !== undefined);
    if (validDatos.length === 0) return null;

    const startIndex = Math.max(0, validDatos.length - LIQ_CONFIG.lookback);
    const velasAnalisis = validDatos.slice(startIndex);
    const precioActual = velasAnalisis[velasAnalisis.length - 1].close;

    if (!precioActual || isNaN(precioActual)) return null;

    const apalancamientos = [
        { disp: 0.01, peso: 4 }, 
        { disp: 0.02, peso: 3 }, 
        { disp: 0.04, peso: 2 }, 
        { disp: 0.10, peso: 1 }  
    ];

    let nivelesMap = new Map();

    velasAnalisis.forEach((vela, index) => {
        const pesoVolumen = vela.volume || 1;
        const decaimiento = 1 - (index / velasAnalisis.length);
        const pesoTotal = pesoVolumen * decaimiento;

        apalancamientos.forEach(ap => {
            const precioShort = vela.high * (1 + ap.disp);
            const precioLong = vela.low * (1 - ap.disp);

            const addLevel = (p, esShort) => {
                // Descartar únicamente la liquidez que ya fue consumida/superada por el precio actual
                if (esShort && precioActual >= p) return;
                if (!esShort && precioActual <= p) return;

                const key = Math.round(p * 100) / 100;
                if (!nivelesMap.has(key)) {
                    nivelesMap.set(key, { precio: key, esShort: esShort, intensidad: 0 });
                }
                nivelesMap.get(key).intensidad += pesoTotal * ap.peso;
            };

            addLevel(precioShort, true);
            addLevel(precioLong, false);
        });
    });

    let niveles = Array.from(nivelesMap.values());
    if (niveles.length === 0) return null;

    let maxIntensidad = Math.max(...niveles.map(n => n.intensidad), 1);
    
    // Mapear intensidades relativas y aplicar el filtro flexible
    const nivelesProcesados = niveles
        .map(n => ({
            precio: n.precio,
            esShort: n.esShort,
            intensidadRelativa: n.intensidad / maxIntensidad
        }))
        .filter(n => n.intensidadRelativa >= LIQ_CONFIG.minIntensidadPct);

    // Ordenar de mayor a menor intensidad
    nivelesProcesados.sort((a, b) => b.intensidadRelativa - a.intensidadRelativa);
    
    return { niveles: nivelesProcesados, maxIntensidad };
}

function dibujarLiquidez(datos) {
    limpiarLiquidez();
    let layer = document.getElementById('drawing-layer');
    if (!layer) {
        layer = document.createElement('div');
        layer.id = 'drawing-layer';
        layer.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; overflow: hidden; z-index: 50;';
        const chartContainer = document.getElementById('chart-container') || document.body;
        chartContainer.appendChild(layer);
    }

    const liqData = calcularLiquidezDOM(datos);
    if (!liqData || liqData.niveles.length === 0) return;

    const container = document.createElement('div');
    container.id = 'liquidez-container';
    container.style.cssText = `position: absolute; right: 65px; top: 0; height: 100%; width: ${LIQ_CONFIG.anchoMaxContenedor}px; pointer-events: none; z-index: 90;`;

    liqData.niveles.forEach(nivel => {
        const div = document.createElement('div');
        const anchoRelativo = Math.max(12, nivel.intensidadRelativa * 100); 
        
        let colorBg, colorBorder;
        
        // --- ESCALA DE COLORES POR INTENSIDAD ---
        if (nivel.intensidadRelativa >= 0.65) {
            // 🔥 Zonas de liquidez masiva / muy fuerte: ROJO INTENSO BRILLANTE
            colorBg = 'rgba(255, 30, 30, 0.8)';
            colorBorder = 'rgba(255, 0, 0, 1)';
        } else if (nivel.intensidadRelativa >= 0.35) {
            // ⚡ Zonas moderadas: NARANJA / AMARILLO
            colorBg = 'rgba(255, 165, 0, 0.6)';
            colorBorder = 'rgba(255, 140, 0, 0.9)';
        } else {
            // 💧 Zonas menores (toda la liquidez base): Tonos tenues según si es short o long
            colorBg = nivel.esShort ? 'rgba(255, 100, 100, 0.3)' : 'rgba(50, 205, 50, 0.3)';
            colorBorder = nivel.esShort ? 'rgba(255, 100, 100, 0.6)' : 'rgba(50, 205, 50, 0.6)';
        }

        div.style.cssText = `
            position: absolute;
            right: 0;
            width: ${anchoRelativo}%;
            height: 4px;
            background: ${colorBg};
            border-left: 2px solid ${colorBorder};
            transition: top 0.1s;
        `;
        
        container.appendChild(div);

        const update = () => {
            if (!window.candlestickSeries || typeof window.candlestickSeries.priceToCoordinate !== 'function') return;
            const y = window.candlestickSeries.priceToCoordinate(nivel.precio);

            if (y !== null) {
                div.style.top = (y - 2) + 'px';
                div.style.display = 'block';
            } else {
                div.style.display = 'none';
            }
        };

        update();
        window.liquidezLines.push({ update });
    });
    
    layer.appendChild(container);

    if (!window.liquidezInterval) {
        window.liquidezInterval = setInterval(() => {
            if (window.liquidezActiva && window.liquidezLines) {
                window.liquidezLines.forEach(l => l.update());
            }
        }, 50);
    }
}

window.limpiarLiquidez = function() {
    const container = document.getElementById('liquidez-container');
    if (container) container.remove();
    window.liquidezLines = [];
    if (window.liquidezInterval) {
        clearInterval(window.liquidezInterval);
        window.liquidezInterval = null;
    }
};