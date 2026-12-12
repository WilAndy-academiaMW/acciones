window.vpvrActivo = false;
window.vpvrLines = [];
window.vpvrInterval = null;

window.toggleVPVR = function() {
    window.vpvrActivo = !window.vpvrActivo;
    const layer = document.getElementById('drawing-layer'); // Aseguramos la capa
    
    if (window.vpvrActivo) {
        if (!window.seriesData || window.seriesData.length === 0) {
            console.warn("⚠️ No hay datos de velas cargados para calcular el VPVR.");
            window.vpvrActivo = false;
            return;
        }
        dibujarVPVR(window.seriesData);
    } else {
        limpiarVPVR();
    }
};

function calcularVPVR(datos, numFranjas = 50) {
    // 1. Limpiar datos vacíos
    const validDatos = datos.filter(d => d.close !== undefined);
    if (validDatos.length === 0) return null;

    const precios = validDatos.map(d => d.close);
    const min = Math.min(...precios);
    const max = Math.max(...precios);
    const rango = max - min;
    
    if (rango === 0) return null; // Evitar errores si el gráfico está plano

    const histograma = new Array(numFranjas).fill(0);
    
    // 2. ¿Tenemos volumen real? Si no, contamos cuántas velas pasaron por ahí (TPO)
    const usaVolumen = validDatos.some(d => d.volume && d.volume > 0);

    validDatos.forEach(d => {
        const indice = Math.floor(((d.close - min) / rango) * (numFranjas - 1));
        const valorAInsertar = usaVolumen ? d.volume : 1; 
        histograma[indice] += valorAInsertar;
    });

    const maxVol = Math.max(...histograma);
    return { histograma, min, max, rango, maxVol, numFranjas };
}

function dibujarVPVR(datos) {
    limpiarVPVR();
    let layer = document.getElementById('drawing-layer');
    if (!layer) {
        // Creamos la capa de dibujo dinámicamente si no existe en el DOM
        layer = document.createElement('div');
        layer.id = 'drawing-layer';
        layer.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; overflow: hidden; z-index: 50;';
        const chartContainer = document.getElementById('chart-container') || document.body;
        chartContainer.appendChild(layer);
    }

    const vpvrData = calcularVPVR(datos);
    if (!vpvrData || vpvrData.maxVol === 0) return;

    const container = document.createElement('div');
    container.id = 'vpvr-container';
    container.style.cssText = 'position: absolute; left: 0; top: 0; height: 100%; width: 180px; pointer-events: none; z-index: 90;';
    
    const tamanoFranja = vpvrData.rango / vpvrData.numFranjas;

    vpvrData.histograma.forEach((vol, i) => {
        if (vol === 0) return; // No dibujar barras vacías

        const div = document.createElement('div');
        const anchoRelativo = (vol / vpvrData.maxVol) * 100;
        
        // El POC (Punto de control) va en Amarillo (#FFC107), el resto azul semitransparente
        const esPOC = (vol === vpvrData.maxVol);
        const colorBg = esPOC ? 'rgba(255, 193, 7, 0.6)' : 'rgba(33, 150, 243, 0.3)';
        const colorBorder = esPOC ? '#FFC107' : 'rgba(33, 150, 243, 0.8)';

        div.style.cssText = `
            position: absolute;
            left: 0;
            width: ${anchoRelativo}%;
            background: ${colorBg};
            border-top: 1px solid rgba(0,0,0,0.3);
            border-right: 2px solid ${colorBorder};
            transition: top 0.1s, height 0.1s;
        `;
        
        container.appendChild(div);

        // Función para anclar la barra a su precio en el gráfico
        const precioCentro = vpvrData.min + (i * tamanoFranja) + (tamanoFranja / 2);
        
        const update = () => {
            if (!window.candlestickSeries || typeof window.candlestickSeries.priceToCoordinate !== 'function') return;
            
            const yTop = window.candlestickSeries.priceToCoordinate(precioCentro + tamanoFranja / 2);
            const yBottom = window.candlestickSeries.priceToCoordinate(precioCentro - tamanoFranja / 2);

            if (yTop !== null && yBottom !== null) {
                div.style.top = Math.min(yTop, yBottom) + 'px';
                div.style.height = Math.abs(yBottom - yTop) + 'px';
                div.style.display = 'block';
            } else {
                div.style.display = 'none'; // Ocultar si sale de la pantalla
            }
        };

        update();
        window.vpvrLines.push({ update });
    });
    
    layer.appendChild(container);

    // Motor de actualización suave cuando haces zoom o mueves el gráfico
    if (!window.vpvrInterval) {
        window.vpvrInterval = setInterval(() => {
            if (window.vpvrActivo && window.vpvrLines) {
                window.vpvrLines.forEach(l => l.update());
            }
        }, 50);
    }
}

window.limpiarVPVR = function() {
    const container = document.getElementById('vpvr-container');
    if (container) container.remove();
    window.vpvrLines = [];
    if (window.vpvrInterval) {
        clearInterval(window.vpvrInterval);
        window.vpvrInterval = null;
    }
};