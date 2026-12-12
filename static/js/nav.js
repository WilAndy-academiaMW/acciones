document.addEventListener('DOMContentLoaded', function() {
    // 1. Ocultar todos los menús al cargar
    document.querySelectorAll('.dropdown-content').forEach(menu => {
        menu.style.display = 'none';
    });

    // 2. Escuchar clics en botones
    document.querySelectorAll('.dropdown-trigger').forEach(trigger => {
        trigger.addEventListener('click', function(event) {
            event.stopPropagation(); // Evita que el clic cierre el menú
            const parent = this.closest('.dropdown');
            const menu = parent.querySelector('.dropdown-content');

            // Cerrar los demás
            document.querySelectorAll('.dropdown-content').forEach(m => {
                if (m !== menu) m.style.display = 'none';
            });

            // Abrir/Cerrar el actual
            if (menu.style.display === 'block') {
                menu.style.display = 'none';
            } else {
                menu.style.display = 'block';
            }
        });
    });

    // 3. Cerrar al hacer clic fuera
    document.addEventListener('click', function(event) {
        if (!event.target.closest('.dropdown')) {
            document.querySelectorAll('.dropdown-content').forEach(m => {
                m.style.display = 'none';
            });
        }
    });
});