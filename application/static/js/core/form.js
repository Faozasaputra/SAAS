import { el } from './dom.js';
import { act, button, modal, toast } from './ui.js';

let serial = 0;

export function control(field, value) {
  const id = `f${++serial}`;
  const common = { id, name: field.name, required: field.required, 'aria-describedby': `${id}-error` };
  const current = value ?? field.value ?? '';
  let input;
  if (field.type === 'select') {
    input = el('select', common, !field.required && el('option', { value: '' }, field.empty ?? 'Tidak dipilih'),
      field.options.map(([key, label]) => el('option', { value: String(key), selected: String(key) === String(current) }, label)));
  } else if (field.type === 'checkbox') {
    input = el('input', { ...common, required: false, type: 'checkbox', checked: Boolean(current) });
  } else if (field.type === 'textarea') {
    input = el('textarea', { ...common, maxlength: field.maxlength?.toString() }, String(current));
  } else {
    input = el('input', { ...common, type: field.type ?? 'text', inputmode: field.inputmode, value: String(current), min: field.min?.toString(), max: field.max?.toString(), step: field.step, maxlength: field.maxlength?.toString(), autocomplete: field.autocomplete ?? 'off' });
  }
  const label = el('label', { for: id }, field.label);
  const error = el('span', { class: 'error', id: `${id}-error`, hidden: true });
  const hint = field.hint && el('span', { class: 'small muted' }, field.hint);
  const wrapper = field.type === 'checkbox' ? el('div', { class: 'field check' }, input, label, error)
    : el('div', { class: `field ${field.full ? 'full' : ''}` }, label, input, hint, error);
  const show = (message) => {
    error.hidden = !message;
    error.textContent = message ?? '';
    if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  };
  input.addEventListener('input', () => show());
  return { field, input, wrapper, show, read: () => (field.type === 'checkbox' ? input.checked : input.value.trim() || null) };
}

export function buildForm(fields, values, { submit, label, onCancel }) {
  const controls = fields.map((field) => control(field, values?.[field.name]));
  const general = el('p', { class: 'notice bad', role: 'alert', hidden: true });
  const save = button(label, { kind: 'primary', type: 'submit' });
  const form = el('form', { class: 'stack', novalidate: true }, general, el('div', { class: 'fields' }, controls.map((item) => item.wrapper)),
    el('footer', {}, onCancel && button('Batal', { onclick: onCancel }), save));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    general.hidden = true;
    let invalid;
    for (const item of controls) {
      const message = item.input.validity.valueMissing ? 'Wajib diisi.' : item.input.validity.valid ? null : item.input.validationMessage;
      item.show(message);
      if (message) invalid ??= item.input;
    }
    if (invalid) { invalid.focus(); return; }
    save.disabled = true;
    try {
      await submit(Object.fromEntries(controls.map((item) => [item.field.name, item.read()])));
    } catch (error) {
      const known = controls.filter((item) => error.fields?.[item.field.name]);
      known.forEach((item) => item.show(error.fields[item.field.name]));
      known[0]?.input.focus();
      if (!known.length) { general.textContent = Object.values(error.fields ?? {})[0] ?? error.message; general.hidden = false; }
    } finally { save.disabled = false; }
  });
  return form;
}

export function formDialog(title, fields, values, submit, { label = 'Simpan', success = 'Perubahan disimpan.' } = {}) {
  const form = buildForm(fields, values, {
    label,
    onCancel: () => dialog.close(),
    submit: async (data) => { await submit(data); dialog.close(); if (success) toast(success); },
  });
  const dialog = modal(title, form);
  form.querySelector('input, select, textarea')?.focus();
  return dialog;
}

export { act };
