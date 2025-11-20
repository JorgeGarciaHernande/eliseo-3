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
    
    // Limpiar antes de buscar
    ventaActual = null;
    document.getElementById('ventaInfo').style.display = 'none';
    document.getElementById('formDevolucion').reset(); // Resetea el formulario
    document.getElementById('ventaIDDevolucion').value = ventaID; // Pone el ID de nuevo

    try {
        const response = await API.getDetalleVenta(ventaID);
        if (response.success) {
            ventaActual = response;

            // --- ¡NUEVA VALIDACIÓN 1! ---
            // Revisar si la venta ya está totalmente devuelta
            const detalle = ventaActual.detalle || [];
            if (detalle.length > 0) {
                const totalmenteDevuelta = detalle.every(p => 
                    (p.CantidadDevuelta || 0) >= p.Cantidad
                );
                
                if (totalmenteDevuelta) {
                    showNotification('Ey! Esta venta ya ha sido devuelta en su totalidad.', 'warning');
                    ventaActual = null;
                    return; // No mostramos nada
                }
            }
            // --- FIN VALIDACIÓN 1 ---

            mostrarVenta(ventaID);
        } else {
            showNotification(response.message || 'Venta no encontrada', 'error');
        }
    } catch (error) {
        showNotification('Error buscando venta', 'error');
        ventaActual = null;
        document.getElementById('ventaInfo').style.display = 'none';
    }
}

function mostrarVenta(ventaID) {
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
                    <th>Seleccionar</th>
                    <th>Producto</th>
                    <th>Cant. Comprada</th>
                    <th>Cant. Devuelta</th>
                    <th>Cant. Pendiente</th>
                    <th>Cantidad a Devolver</th>
                </tr>
            </thead>
            <tbody>
                ${detalle.map((p, idx) => {
                    // --- ¡NUEVA LÓGICA DE CANTIDADES! ---
                    const cantidadComprada = p.Cantidad;
                    const cantidadDevueltaPreviamente = p.CantidadDevuelta || 0;
                    const cantidadPendiente = cantidadComprada - cantidadDevueltaPreviamente;
                    const puedeDevolver = cantidadPendiente > 0;
                    // --- FIN LÓGICA ---

                    return `
                    <tr>
                        <td>
                            <input type="checkbox" class="devolucion-check" 
                                data-index="${idx}" 
                                ${!puedeDevolver ? 'disabled' : ''}> </td>
                        <td>${p.NombreProducto}</td>
                        <td>${cantidadComprada}</td>
                        <td>${cantidadDevueltaPreviamente}</td>
                        <td><strong>${cantidadPendiente}</strong></td>
                        <td>
                            <input type="number" class="devolucion-cantidad" 
                                data-index="${idx}" 
                                min="1" 
                                max="${cantidadPendiente}" value="${cantidadPendiente}" ${!puedeDevolver ? 'disabled' : 'required'}> </td>
                    </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
    `;
    
    document.getElementById('ventaInfo').style.display = 'block';
    
    // Event listeners para checkboxes
    document.querySelectorAll('.devolucion-check').forEach(check => {
        check.addEventListener('change', (e) => {
            const index = e.target.dataset.index;
            const cantidadInput = document.querySelector(`.devolucion-cantidad[data-index="${index}"]`);
            
            // Solo habilitamos el input si el checkbox está marcado
            // El input ya estará deshabilitado por defecto si no se puede devolver
            if (cantidadInput.max > 0) { 
                cantidadInput.disabled = !e.target.checked;
            }
        });
    });

    // Deshabilitar todos los inputs de cantidad al inicio
    document.querySelectorAll('.devolucion-cantidad').forEach(input => {
        if (input.max > 0) { // Solo deshabilitamos los que sí se pueden devolver
            input.disabled = true;
        }
    });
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
    
    const productos = [];
    const checks = document.querySelectorAll('.devolucion-check:checked');
    
    if (checks.length === 0) {
        showNotification('Seleccione al menos un producto para devolver', 'warning');
        return;
    }
    
    let errorValidacion = false; // Bandera de control

    checks.forEach(check => {
        if (errorValidacion) return; // Si ya hay un error, no seguir
        
        const index = check.dataset.index;
        const cantidadInput = document.querySelector(`.devolucion-cantidad[data-index="${index}"]`);
        const cantidadADevolver = parseInt(cantidadInput.value);
        const producto = ventaActual.detalle[index];
        
        // --- ¡NUEVA VALIDACIÓN 2! ---
        // Doble chequeo contra la cantidad pendiente
        const cantidadPendiente = (producto.Cantidad || 0) - (producto.CantidadDevuelta || 0);

        if (cantidadADevolver <= 0) {
            showNotification(`La cantidad a devolver de "${producto.NombreProducto}" debe ser mayor a 0.`, 'warning');
            errorValidacion = true;
            return;
        }

        if (cantidadADevolver > cantidadPendiente) {
            showNotification(`No puedes devolver ${cantidadADevolver} de "${producto.NombreProducto}". Solo quedan ${cantidadPendiente} pendientes.`, 'error');
            cantidadInput.value = cantidadPendiente; // Corregir valor en el input
            errorValidacion = true;
            return;
        }
        // --- FIN VALIDACIÓN 2 ---

        // Chequeo de ProductoID que estaba en el código original
        if (!producto.ProductoID) {
            console.error('ERROR: ProductoID no existe en el detalle', producto);
            showNotification('Error: Datos de producto incompletos', 'error');
            errorValidacion = true;
            return;
        }
        
        productos.push({
            productoID: producto.ProductoID,
            cantidad: cantidadADevolver
        });
    });
    
    // Si hubo un error en el bucle, detener el proceso
    if (errorValidacion) {
        return;
    }
    
    const devolucion = {
        ventaID: parseInt(document.getElementById('ventaIDDevolucion').value),
        usuarioID: currentUser.id,
        motivo,
        productos
    };
    
    try {
        const response = await API.registrarDevolucion(devolucion);
        if (response.success) {
            showNotification('Devolución procesada exitosamente', 'success');
            document.getElementById('formDevolucion').reset();
            document.getElementById('ventaInfo').style.display = 'none';
            ventaActual = null;
        }
    } catch (error) {
        console.error('Error completo:', error);
        showNotification(error.message || 'Error procesando devolución', 'error');
    }
}