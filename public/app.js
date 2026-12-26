const form = document.querySelector('#product-form');
const formTitle = document.querySelector('#form-title');
const cancel = document.querySelector('#cancel');
const local = document.querySelector('#local-products');
const partner = document.querySelector('#partner-products');
const localStatus = document.querySelector('#local-status');
const partnerStatus = document.querySelector('#partner-status');
const refresh = document.querySelector('#refresh');
const currency = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'PLN' });
let editingId = null;
let saving = false;

async function request(path, method = 'GET', body) {
    const response = await fetch(path, {
        method,
        headers: body && { 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body)
    });
    if (response.status === 204) return;
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.message);
    return payload;
}

function resetForm() {
    editingId = null;
    form.reset();
    formTitle.textContent = 'Add a product';
    cancel.hidden = true;
}

function edit(product) {
    editingId = product.id;
    form.elements.name.value = product.name;
    form.elements.description.value = product.description;
    form.elements.price.value = (product.priceCents / 100).toFixed(2);
    form.elements.stock.value = product.stock;
    formTitle.textContent = 'Edit product';
    cancel.hidden = false;
    form.elements.name.focus();
}

function element(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
}

function render(list, products, editable) {
    list.replaceChildren(...products.map(product => {
        const row = element('li', '');
        row.append(element('h3', product.name));
        if (product.description) row.append(element('p', product.description));
        row.append(element('p', `${currency.format(product.priceCents / 100)} · ${product.stock} in stock`));
        if (editable) {
            const actions = element('div', '');
            actions.className = 'actions';
            const editButton = element('button', 'Edit');
            const deleteButton = element('button', 'Delete');
            editButton.className = deleteButton.className = 'secondary';
            editButton.addEventListener('click', () => { if (!saving) edit(product); });
            deleteButton.addEventListener('click', () => {
                if (!saving && window.confirm(`Delete “${product.name}”?`)) {
                    save(async () => {
                        await request('/api/products/' + product.id, 'DELETE');
                        if (editingId === product.id) resetForm();
                    }, 'Product deleted.');
                }
            });
            actions.append(editButton, deleteButton);
            row.append(actions);
        }
        return row;
    }));
}

async function loadLocal(message) {
    const products = await request('/api/products');
    render(local, products, true);
    localStatus.textContent = message || (products.length ? '' : 'No products yet. Add one using the form.');
}

async function save(action, message) {
    saving = true;
    for (const control of form.elements) control.disabled = true;
    try {
        await action();
        try { await loadLocal(message); }
        catch { localStatus.textContent = message + ' Reload to refresh the list.'; }
    } catch (error) {
        localStatus.textContent = error.message || 'Could not save product.';
    } finally {
        for (const control of form.elements) control.disabled = false;
        saving = false;
    }
}

async function loadPartner() {
    refresh.disabled = true;
    partnerStatus.textContent = 'Loading partner products…';
    try {
        const { products } = await request('/api/external-products');
        render(partner, products, false);
        partnerStatus.textContent = products.length ? '' : 'The partner catalog is empty.';
    } catch (error) {
        partner.replaceChildren();
        partnerStatus.textContent = error.message || 'Partner catalog is temporarily unavailable.';
    } finally {
        refresh.disabled = false;
    }
}

cancel.addEventListener('click', resetForm);
refresh.addEventListener('click', loadPartner);
form.addEventListener('submit', event => {
    event.preventDefault();
    if (saving) return;
    const product = {
        name: form.elements.name.value,
        description: form.elements.description.value,
        priceCents: Math.round(Number(form.elements.price.value) * 100),
        stock: Number(form.elements.stock.value)
    };
    const id = editingId;
    save(async () => {
        await request(id === null ? '/api/products' : '/api/products/' + id, id === null ? 'POST' : 'PUT', product);
        resetForm();
    }, id === null ? 'Product added.' : 'Product updated.');
});
loadLocal().catch(error => { localStatus.textContent = error.message; });
loadPartner();
