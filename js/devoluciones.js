// DEVOLUCIONES
let ventaActual = null;

async function initDevoluciones() {
    setupDevolucionesEvents();
}

function setupDevolucionesEvents() {
    const btnBuscar = document.getElementById('btnBuscarVenta');
    if (btnBuscar) {
        btnBuscar.addEventListener('click', buscarVenta);
    }
    
    const formDevolucion = document.getElementById('formDevolucion');
    if (formDevolucion) {
        formDevolucion.addEventListener('submit', procesarDevolucion);
    }
}

async function buscarVenta() {
    const ventaID = parseInt(document.getElementById('ventaIDDevolucion').value);
    
    if (!ventaID) {
        showNotification('Ingrese un ID de venta', 'warning');
        return;
    }
    
    try {
        const response = await API.getDetalleVenta(ventaID);
        if (response.success) {
            ventaActual = response;
            mostrarVenta();
        } else {
            showNotification(response.message || 'Venta no encontrada', 'error');
        }
    } catch (error) {
        showNotification('Error buscando venta', 'error');
    }
}

function mostrarVenta() {
    if (!ventaActual) return;
    
    const venta = ventaActual.venta;
    const detalle = ventaActual.detalle;
    
    document.getElementById('ventaFecha').textContent = new Date(venta.FechaVenta).toLocaleString('es-MX');
    document.getElementById('ventaTotal').textContent = formatMoney(venta.TotalVenta);
    document.getElementById('ventaCajero').textContent = venta.Cajero;
    
    const productosContainer = document.getElementById('ventaProductos');
    productosContainer.innerHTML = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>Producto</th>
                    <th>Cantidad</th>
                    <th>Precio Unit.</th>
                    <th>Subtotal</th>
                </tr>
            </thead>
            <tbody>
                ${detalle.map(p => `
                    <tr>
                        <td>${p.NombreProducto}</td>
                        <td>${p.Cantidad}</td>
                        <td>${formatMoney(p.PrecioUnitario)}</td>
                        <td>${formatMoney(p.Subtotal)}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
        <div style="background: #FFF3CD; padding: 15px; border-radius: 8px; margin-top: 20px; border-left: 4px solid #FF9800;">
            <strong>⚠️ ATENCIÓN:</strong> Al procesar esta devolución se devolverán <strong>TODOS</strong> los productos de la venta.
        </div>
    `;
    
    document.getElementById('ventaInfo').style.display = 'block';
}

async function procesarDevolucion(e) {
    e.preventDefault();
    
    if (!ventaActual) {
        showNotification('Busque una venta primero', 'warning');
        return;
    }
    
    const motivo = document.getElementById('motivoDevolucion').value.trim();
    if (!motivo) {
        showNotification('Ingrese el motivo de la devolución', 'warning');
        return;
    }
    
    // DEVOLVER TODOS LOS PRODUCTOS CON SU CANTIDAD COMPLETA
    const productos = ventaActual.detalle.map(producto => ({
        productoID: producto.ProductoID,
        cantidad: producto.Cantidad
    }));
    
    const devolucion = {
        ventaID: parseInt(document.getElementById('ventaIDDevolucion').value),
        usuarioID: currentUser.id,
        motivo,
        productos
    };
    
    // Confirmación antes de procesar
    if (!confirm(`⚠️ CONFIRMACIÓN\n\nSe devolverán TODOS los productos de esta venta:\n\nTotal: ${formatMoney(ventaActual.venta.TotalVenta)}\nProductos: ${productos.length}\n\n¿Estás seguro?`)) {
        return;
    }
    
    try {
        const response = await API.registrarDevolucion(devolucion);
        if (response.success) {
            showNotification('¡Devolución TOTAL procesada exitosamente!', 'success');
            document.getElementById('formDevolucion').reset();
            document.getElementById('ventaInfo').style.display = 'none';
            ventaActual = null;
        }
    } catch (error) {
        showNotification('Error procesando devolución', 'error');
    }
}