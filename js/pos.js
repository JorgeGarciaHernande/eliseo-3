// PUNTO DE VENTA
let cart = [];
let formasPagoDisponibles = [];
let selectedFormaPago = null;

async function initPOS() {
    await cargarProductos();
    await cargarFormasPago();
    setupPOSEvents();
}

async function cargarProductos(query = '') {
    const response = await API.buscarProductos(query);
    if (response.success) {
        renderProductos(response.data);
    }
}

function renderProductos(productos) {
    const grid = document.getElementById('productGrid');
    grid.innerHTML = productos.map(p => `
        <div class="product-card" onclick="agregarAlCarrito(${p.ProductoID}, '${p.NombreProducto}', ${p.PrecioVenta}, ${p.StockActual})">
            <h4>${p.NombreProducto}</h4>
            <div class="price">${formatMoney(p.PrecioVenta)}</div>
            <div class="stock">Stock: ${p.StockActual}</div>
        </div>
    `).join('');
}

function agregarAlCarrito(id, nombre, precio, stock) {
    const existing = cart.find(item => item.productoID === id);
    if (existing) {
        if (existing.cantidad < stock) {
            existing.cantidad++;
        } else {
            showNotification('Stock insuficiente', 'warning');
            return;
        }
    } else {
        cart.push({
            productoID: id,
            nombre,
            precioUnitario: precio,
            cantidad: 1
        });
    }
    renderCarrito();
}

function renderCarrito() {
    const container = document.getElementById('cartItems');
    if (cart.length === 0) {
        container.innerHTML = '<p class="cart-empty">No hay productos en el carrito</p>';
        document.getElementById('cartTotal').textContent = '$0.00';
        return;
    }
    
    container.innerHTML = cart.map((item, idx) => `
        <div class="cart-item">
            <div class="cart-item-info">
                <h5>${item.nombre}</h5>
                <p>${formatMoney(item.precioUnitario)} x ${item.cantidad}</p>
            </div>
            <div class="cart-item-qty">
                <button class="qty-btn" onclick="cambiarCantidad(${idx}, -1)">-</button>
                <span>${item.cantidad}</span>
                <button class="qty-btn" onclick="cambiarCantidad(${idx}, 1)">+</button>
            </div>
            <button class="cart-item-remove" onclick="eliminarDelCarrito(${idx})">✕</button>
        </div>
    `).join('');
    
    const total = cart.reduce((sum, item) => sum + (item.precioUnitario * item.cantidad), 0);
    document.getElementById('cartTotal').textContent = formatMoney(total);
}

function cambiarCantidad(idx, delta) {
    cart[idx].cantidad += delta;
    if (cart[idx].cantidad <= 0) {
        cart.splice(idx, 1);
    }
    renderCarrito();
}

function eliminarDelCarrito(idx) {
    cart.splice(idx, 1);
    renderCarrito();
}

async function cargarFormasPago() {
    const response = await API.getFormasPago();
    if (response.success) {
        formasPagoDisponibles = response.data;
        renderFormasPago();
    }
}

function renderFormasPago() {
    const container = document.getElementById('paymentOptions');
    container.innerHTML = formasPagoDisponibles.map(fp => `
        <div class="payment-option" onclick="seleccionarFormaPago(${fp.FormaPagoID})">
            ${fp.NombreFormaPago}
        </div>
    `).join('');
}

function seleccionarFormaPago(id) {
    selectedFormaPago = id;
    document.querySelectorAll('.payment-option').forEach(opt => opt.classList.remove('active'));
    event.target.classList.add('active');

    const montoRecibidoInput = document.getElementById('montoRecibido');
    const formaPago = formasPagoDisponibles.find(fp => fp.FormaPagoID === id);
    
    if (!formaPago) return;

    if (formaPago.NombreFormaPago.trim().toLowerCase() === 'efectivo') {
        montoRecibidoInput.disabled = false;
        montoRecibidoInput.value = '';
        montoRecibidoInput.focus();
    } else {
        const total = cart.reduce((sum, item) => sum + (item.precioUnitario * item.cantidad), 0);
        montoRecibidoInput.disabled = true; 
        montoRecibidoInput.value = total.toFixed(2); 
    }
    calcularCambio();
}

function setupPOSEvents() {
    document.getElementById('searchProduct').addEventListener('input', (e) => {
        cargarProductos(e.target.value);
    });
    
    document.getElementById('montoRecibido').addEventListener('input', calcularCambio);
    document.getElementById('btnClearCart').addEventListener('click', limpiarCarrito);
    document.getElementById('btnFinalizarVenta').addEventListener('click', finalizarVenta);
}

function calcularCambio() {
    const total = cart.reduce((sum, item) => sum + (item.precioUnitario * item.cantidad), 0);
    const recibido = parseFloat(document.getElementById('montoRecibido').value) || 0;
    const cambio = recibido - total;
    document.getElementById('cambioAmount').textContent = formatMoney(cambio < 0 ? 0 : cambio);
}

function limpiarCarrito() {
    cart = [];
    renderCarrito();
    document.getElementById('montoRecibido').value = '';
    document.getElementById('cambioAmount').textContent = '$0.00';
    
    document.getElementById('montoRecibido').disabled = false;
    selectedFormaPago = null;
    document.querySelectorAll('.payment-option').forEach(opt => opt.classList.remove('active'));
}

async function finalizarVenta() {
    if (cart.length === 0) {
        showNotification('El carrito está vacío', 'warning');
        return;
    }
    
    if (!selectedFormaPago) {
        showNotification('Seleccione una forma de pago', 'warning');
        return;
    }
    
    const total = cart.reduce((sum, item) => sum + (item.precioUnitario * item.cantidad), 0);
    const recibido = parseFloat(document.getElementById('montoRecibido').value) || 0;
    
    if (recibido < total) {
        showNotification('Monto insuficiente', 'warning');
        return;
    }
    
    const venta = {
        usuarioID: currentUser.id,
        productos: cart,
        formasPago: [{ formaPagoID: selectedFormaPago, monto: total }]
    };
    
    try {
        const response = await API.registrarVenta(venta);
        if (response.success) {
            showNotification('Venta registrada exitosamente', 'success');
            generarTicketPDF(response.ventaID, cart, total, recibido);
            limpiarCarrito();
        }
    } catch (error) {
        showNotification('Error registrando venta', 'error');
    }
}

function generarTicketPDF(ventaID, items, total, recibido) {
    // Verificar que PDFMake esté cargado
    if (typeof pdfMake === 'undefined') {
        console.error('PDFMake no está cargado');
        alert('Error: No se puede generar el ticket. Recarga la página.');
        return;
    }

    const docDefinition = {
        pageSize: {
            width: 226.77, // 80mm
            height: 'auto'
        },
        pageMargins: [10, 10, 10, 10],
        content: [
            // ENCABEZADO
            {
                text: 'TIENDA DON PACO',
                style: 'header',
                alignment: 'center',
                margin: [0, 0, 0, 5]
            },
            {
                text: 'RFC: XXXX000000XXX',
                alignment: 'center',
                fontSize: 8,
                margin: [0, 0, 0, 2]
            },
            {
                text: 'Av. Principal #123, Col. Centro',
                alignment: 'center',
                fontSize: 8,
                margin: [0, 0, 0, 2]
            },
            {
                text: 'Tel: (81) 1234-5678',
                alignment: 'center',
                fontSize: 8,
                margin: [0, 0, 0, 5]
            },
            
            // LÍNEA
            {
                canvas: [{
                    type: 'line',
                    x1: 0, y1: 0,
                    x2: 206.77, y2: 0,
                    lineWidth: 1,
                    dash: { length: 2 }
                }],
                margin: [0, 5, 0, 5]
            },
            
            // INFO VENTA
            {
                columns: [
                    { text: `Ticket: #${ventaID}`, fontSize: 9, width: '50%', bold: true },
                    { text: `Fecha: ${new Date().toLocaleDateString('es-MX')}`, fontSize: 9, width: '50%', alignment: 'right' }
                ],
                margin: [0, 0, 0, 2]
            },
            {
                columns: [
                    { text: `Cajero: ${currentUser.nombre}`, fontSize: 8, width: '50%' },
                    { text: `Hora: ${new Date().toLocaleTimeString('es-MX')}`, fontSize: 8, width: '50%', alignment: 'right' }
                ],
                margin: [0, 0, 0, 5]
            },
            
            // LÍNEA
            {
                canvas: [{
                    type: 'line',
                    x1: 0, y1: 0,
                    x2: 206.77, y2: 0,
                    lineWidth: 1,
                    dash: { length: 2 }
                }],
                margin: [0, 5, 0, 5]
            },
            
            // PRODUCTOS
            {
                text: 'ARTÍCULOS',
                style: 'subheader',
                margin: [0, 0, 0, 5]
            },
            
            // LISTA DE PRODUCTOS
            ...items.map(item => [
                {
                    text: item.nombre,
                    fontSize: 9,
                    bold: true,
                    margin: [0, 2, 0, 1]
                },
                {
                    columns: [
                        { 
                            text: `  ${item.cantidad} x ${formatMoney(item.precioUnitario)}`, 
                            fontSize: 9,
                            width: '60%'
                        },
                        { 
                            text: formatMoney(item.precioUnitario * item.cantidad), 
                            fontSize: 9,
                            width: '40%',
                            alignment: 'right',
                            bold: true
                        }
                    ],
                    margin: [0, 0, 0, 3]
                }
            ]).flat(),
            
            // LÍNEA
            {
                canvas: [{
                    type: 'line',
                    x1: 0, y1: 0,
                    x2: 206.77, y2: 0,
                    lineWidth: 1
                }],
                margin: [0, 5, 0, 5]
            },
            
            // TOTALES
            {
                columns: [
                    { text: 'SUBTOTAL:', fontSize: 10, width: '60%', alignment: 'right' },
                    { text: formatMoney(total), fontSize: 10, width: '40%', alignment: 'right' }
                ],
                margin: [0, 2, 0, 2]
            },
            {
                columns: [
                    { text: 'TOTAL:', fontSize: 13, bold: true, width: '60%', alignment: 'right' },
                    { text: formatMoney(total), fontSize: 13, bold: true, width: '40%', alignment: 'right' }
                ],
                margin: [0, 2, 0, 5]
            },
            
            // LÍNEA
            {
                canvas: [{
                    type: 'line',
                    x1: 0, y1: 0,
                    x2: 206.77, y2: 0,
                    lineWidth: 1,
                    dash: { length: 2 }
                }],
                margin: [0, 5, 0, 5]
            },
            
            // PAGO
            {
                columns: [
                    { text: 'Efectivo Recibido:', fontSize: 10, width: '60%', alignment: 'right' },
                    { text: formatMoney(recibido), fontSize: 10, width: '40%', alignment: 'right' }
                ],
                margin: [0, 2, 0, 2]
            },
            {
                columns: [
                    { text: 'CAMBIO:', fontSize: 11, bold: true, width: '60%', alignment: 'right' },
                    { text: formatMoney(recibido - total), fontSize: 11, bold: true, width: '40%', alignment: 'right' }
                ],
                margin: [0, 2, 0, 8]
            },
            
            // LÍNEA
            {
                canvas: [{
                    type: 'line',
                    x1: 0, y1: 0,
                    x2: 206.77, y2: 0,
                    lineWidth: 1,
                    dash: { length: 2 }
                }],
                margin: [0, 5, 0, 10]
            },
            
            // PIE DE PÁGINA
            {
                text: '¡GRACIAS POR SU COMPRA!',
                alignment: 'center',
                fontSize: 12,
                bold: true,
                margin: [0, 5, 0, 3]
            },
            {
                text: 'Vuelva Pronto',
                alignment: 'center',
                fontSize: 10,
                margin: [0, 0, 0, 5]
            },
            {
                text: `Ticket #${ventaID} | ${new Date().toLocaleDateString('es-MX')} ${new Date().toLocaleTimeString('es-MX')}`,
                alignment: 'center',
                fontSize: 7,
                color: '#999',
                margin: [0, 5, 0, 10]
            }
        ],
        styles: {
            header: {
                fontSize: 16,
                bold: true
            },
            subheader: {
                fontSize: 11,
                bold: true
            }
        },
        defaultStyle: {
            fontSize: 9
        }
    };
    
    // Generar PDF
    try {
        pdfMake.createPdf(docDefinition).download(`ticket-${ventaID}.pdf`);
        console.log('Ticket PDF generado:', ventaID);
    } catch (error) {
        console.error('Error generando PDF:', error);
        alert('Error al generar el ticket PDF');
    }
}