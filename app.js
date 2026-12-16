(function () {
  'use strict';

  const EGGS_PER_CUBETA = 30;
  const CUBETAS_PER_GAVETA = 12;
  const EGGS_PER_GAVETA = EGGS_PER_CUBETA * CUBETAS_PER_GAVETA; // 360
  const STORAGE_KEY = 'scalam_envio_huevos_v1';

  // Catálogo oficial actualizado de los 16 códigos de huevos
  const EGG_CODES = [
    { code: 'HV',   description: 'Huevos verdes pequeños',                            short: 'H. verdes pequeños' },
    { code: 'PA',   description: 'Huevos marrones pequeños marcado con 1 punto azul', short: 'Marrones peq. 1 p. azul' },
    { code: 'XN',   description: 'Huevos marrones marcados X negro',                  short: 'Marrones X negro' },
    { code: 'HMV',  description: 'Huevos marrones con V',                             short: 'Marrones con V' },
    { code: '2 PV', description: 'Huevos marrones marcados con 2 puntos color verde', short: 'Marrones 2 puntos verde' },
    { code: 'PN',   description: 'Huevos marrones marcados con 1 punto negro',        short: 'Marrones 1 punto negro' },
    { code: 'HAZ',  description: 'Huevos azules',                                     short: 'Huevos azules' },
    { code: 'HVX',  description: 'Huevos verdes marcados con X azul',                 short: 'Verdes con X azul' },
    { code: 'HMX',  description: 'Huevos marrones marcados con X azul',               short: 'Marrones con X azul' },
    { code: 'HAV',  description: 'Huevos azules marcados con V',                      short: 'Azules con V' },
    { code: 'PR',   description: 'Huevos marrones marcados con 1 punto rojo',         short: 'Marrones 1 punto rojo' },
    { code: 'PRN',  description: 'Huevos marrones marcados con 1 raya roja y 1 raya negra', short: 'Marrones 1 raya roja/negra' },
    { code: 'SM',   description: 'Huevos marrones sin marcar',                        short: 'Marrones sin marcar' },
    { code: 'J',    description: 'Huevos marrones marcados con la letra J',           short: 'Marrones letra J' },
    { code: 'HPL',  description: 'Huevos marrones con una línea lila',                short: 'Marrones 1 línea lila' },
    { code: 'H2PL', description: 'Huevos marrones con dos líneas lila',               short: 'Marrones 2 líneas lila' }
  ];

  const CODE_MAP = new Map(EGG_CODES.map((c, idx) => [c.code, { ...c, order: idx }]));

  const UNIT_LABELS = {
    gaveta: { singular: 'gaveta', plural: 'gavetas' },
    cubeta: { singular: 'cubeta', plural: 'cubetas' },
    sueltos: { singular: 'huevo suelto', plural: 'huevos sueltos' }
  };

  function normalizeCode(code) {
    if (code === 'Sm') return 'SM';
    return code;
  }

  function getTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDateDisplay(isoDate) {
    if (!isoDate) return '';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString('en-US');
  }

  function unitToEggs(unit, quantity) {
    const qty = Math.max(0, Math.floor(Number(quantity) || 0));
    if (unit === 'gaveta') return qty * EGGS_PER_GAVETA;
    if (unit === 'cubeta') return qty * EGGS_PER_CUBETA;
    return qty;
  }

  function itemCubetasUsed(unit, quantity) {
    const qty = Math.max(0, Math.floor(Number(quantity) || 0));
    if (qty <= 0) return 0;
    if (unit === 'gaveta') return qty * CUBETAS_PER_GAVETA;
    if (unit === 'cubeta') return qty;
    return Math.ceil(qty / EGGS_PER_CUBETA);
  }

  // Estado principal
  let state = {
    fecha: getTodayIso(),
    persona: '',
    transportista: '',
    entries: [],      // { id, code, unit, quantity }
    mixedGavetas: []  // { id, count, items: [{ code, unit, quantity }] }
  };

  // Borrador temporal del constructor de gaveta mixta
  let builderDraft = []; // [{ code, unit, quantity }]

  // Referencias DOM
  const els = {
    inputFecha: document.getElementById('inputFecha'),
    inputPersona: document.getElementById('inputPersona'),
    inputTransportista: document.getElementById('inputTransportista'),

    // Tabs de modo
    tabUnitMode: document.getElementById('tabUnitMode'),
    tabGavetaMode: document.getElementById('tabGavetaMode'),
    eggEntryForm: document.getElementById('eggEntryForm'),
    gavetaBuilderPanel: document.getElementById('gavetaBuilderPanel'),

    // Modo 1: Por unidad
    selectCodigo: document.getElementById('selectCodigo'),
    selectUnidad: document.getElementById('selectUnidad'),
    inputCantidad: document.getElementById('inputCantidad'),
    liveConversionPreview: document.getElementById('liveConversionPreview'),

    // Modo 2: Constructor de gaveta mixta
    builderCapacityText: document.getElementById('builderCapacityText'),
    builderCapacityFill: document.getElementById('builderCapacityFill'),
    builderCapacityStatus: document.getElementById('builderCapacityStatus'),
    gavetaItemForm: document.getElementById('gavetaItemForm'),
    builderCodigo: document.getElementById('builderCodigo'),
    builderUnidad: document.getElementById('builderUnidad'),
    builderCantidad: document.getElementById('builderCantidad'),
    builderItemsList: document.getElementById('builderItemsList'),
    builderGavetaCount: document.getElementById('builderGavetaCount'),
    btnClearBuilder: document.getElementById('btnClearBuilder'),
    btnSaveMixedGaveta: document.getElementById('btnSaveMixedGaveta'),

    // Lista de movimientos
    entriesBadge: document.getElementById('entriesBadge'),
    entriesList: document.getElementById('entriesList'),

    // Hoja SCALAM
    sheetFecha: document.getElementById('sheetFecha'),
    sheetPersona: document.getElementById('sheetPersona'),
    sheetTransportista: document.getElementById('sheetTransportista'),
    sheetTotalHuevos: document.getElementById('sheetTotalHuevos'),
    sheetTotalGavetas: document.getElementById('sheetTotalGavetas'),
    sheetTotalCubetas: document.getElementById('sheetTotalCubetas'),
    desgloseBody: document.getElementById('desgloseBody'),
    footTotalGavetas: document.getElementById('footTotalGavetas'),
    footTotalCubetas: document.getElementById('footTotalCubetas'),
    footTotalHuevos: document.getElementById('footTotalHuevos'),
    resumenGavetasBody: document.getElementById('resumenGavetasBody'),
    resumenTotalGavetas: document.getElementById('resumenTotalGavetas'),
    resumenTotalCubetas: document.getElementById('resumenTotalCubetas'),
    catalogGrid: document.getElementById('catalogGrid'),

    // Botones barra superior
    btnLoadExample: document.getElementById('btnLoadExample'),
    btnClearAll: document.getElementById('btnClearAll'),
    btnExportExcel: document.getElementById('btnExportExcel'),
    btnPrintPdf: document.getElementById('btnPrintPdf')
  };

  const openDropdownClosers = [];

  function closeAllCodeDropdowns(exceptContainer) {
    for (const closeFn of openDropdownClosers) {
      closeFn(exceptContainer);
    }
  }

  function setupCodeDropdown(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const selectEl = container.querySelector('select');
    const triggerBtn = container.querySelector('.code-dropdown-trigger');
    const selectedSlot = container.querySelector('.code-dropdown-selected');
    const menuEl = container.querySelector('.code-dropdown-menu');

    function renderSelected(codeValue) {
      const meta = CODE_MAP.get(codeValue) || EGG_CODES[0];
      selectedSlot.innerHTML = `
        <span class="code-pill">${meta.code}</span>
        <span class="code-option-desc">${meta.description}</span>
      `;
      const options = menuEl.querySelectorAll('.code-dropdown-option');
      options.forEach((opt) => {
        const isSelected = opt.dataset.value === meta.code;
        opt.classList.toggle('selected', isSelected);
        opt.setAttribute('aria-selected', String(isSelected));
      });
    }

    function setOpen(isOpen) {
      if (isOpen) {
        closeAllCodeDropdowns(container);
      }
      menuEl.classList.toggle('hidden', !isOpen);
      triggerBtn.setAttribute('aria-expanded', String(isOpen));
      container.classList.toggle('open', isOpen);
      if (isOpen) {
        const currentOpt = menuEl.querySelector('.code-dropdown-option.selected');
        if (currentOpt) {
          currentOpt.scrollIntoView({ block: 'nearest' });
        }
      }
    }

    openDropdownClosers.push((except) => {
      if (except !== container) setOpen(false);
    });

    menuEl.innerHTML = EGG_CODES.map((item) => `
      <button type="button" class="code-dropdown-option" role="option" data-value="${item.code}" aria-selected="false">
        <span class="code-pill">${item.code}</span>
        <span class="code-option-desc">${item.description}</span>
      </button>
    `).join('');

    renderSelected(selectEl.value || EGG_CODES[0].code);

    triggerBtn.addEventListener('click', () => {
      const isCurrentlyOpen = !menuEl.classList.contains('hidden');
      setOpen(!isCurrentlyOpen);
    });

    triggerBtn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const currentIdx = EGG_CODES.findIndex((c) => c.code === selectEl.value);
        const step = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (currentIdx + step + EGG_CODES.length) % EGG_CODES.length;
        selectEl.value = EGG_CODES[nextIdx].code;
        renderSelected(selectEl.value);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    });

    menuEl.addEventListener('click', (e) => {
      const optBtn = e.target.closest('.code-dropdown-option');
      if (!optBtn) return;
      const val = optBtn.dataset.value;
      selectEl.value = val;
      renderSelected(val);
      setOpen(false);
      triggerBtn.focus();
    });
  }

  function populateDropdownAndCatalog() {
    const optionsHtml = EGG_CODES.map(
      (item) => `<option value="${item.code}">${item.code} — ${item.description}</option>`
    ).join('');

    els.selectCodigo.innerHTML = optionsHtml;
    els.builderCodigo.innerHTML = optionsHtml;

    setupCodeDropdown('codeDropdownUnit');
    setupCodeDropdown('codeDropdownBuilder');

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.code-dropdown')) {
        closeAllCodeDropdowns(null);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAllCodeDropdowns(null);
      }
    });

    els.catalogGrid.innerHTML = EGG_CODES.map(
      (item) => `<div class="catalog-item" title="${item.description}"><strong>${item.code}:</strong> ${item.short}</div>`
    ).join('');
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state.fecha = parsed.fecha || getTodayIso();
        state.persona = parsed.persona || '';
        state.transportista = parsed.transportista || '';
        state.entries = Array.isArray(parsed.entries)
          ? parsed.entries
              .map((e) => ({ ...e, code: normalizeCode(e.code) }))
              .filter((e) => CODE_MAP.has(e.code) && e.quantity > 0)
          : [];
        state.mixedGavetas = Array.isArray(parsed.mixedGavetas)
          ? parsed.mixedGavetas
              .map((mg) => ({
                id: mg.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                count: Math.max(1, Math.floor(Number(mg.count) || 1)),
                items: Array.isArray(mg.items)
                  ? mg.items
                      .map((it) => ({ ...it, code: normalizeCode(it.code) }))
                      .filter((it) => CODE_MAP.has(it.code) && it.quantity > 0)
                  : []
              }))
              .filter((mg) => mg.items.length > 0)
          : [];
      }
    } catch (_) {
      // Ignorar si localStorage no está disponible
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignorar errores de almacenamiento
    }
  }

  function describeMixedItems(items) {
    return items.map((it) => {
      if (it.unit === 'cubeta') {
        return `${it.quantity} cub. ${it.code}`;
      }
      return `${it.quantity} sueltos ${it.code}`;
    }).join(' + ');
  }

  function computeBuilderTotals() {
    let cubetasUsed = 0;
    let totalEggs = 0;
    for (const it of builderDraft) {
      cubetasUsed += itemCubetasUsed(it.unit, it.quantity);
      totalEggs += unitToEggs(it.unit, it.quantity);
    }
    return {
      cubetasUsed,
      remaining: Math.max(0, CUBETAS_PER_GAVETA - cubetasUsed),
      totalEggs
    };
  }

  function renderBuilder() {
    const { cubetasUsed, remaining, totalEggs } = computeBuilderTotals();
    const pct = Math.min(100, Math.round((cubetasUsed / CUBETAS_PER_GAVETA) * 100));

    els.builderCapacityText.textContent = `${cubetasUsed} / ${CUBETAS_PER_GAVETA} cubetas`;
    els.builderCapacityFill.style.width = `${pct}%`;
    els.builderCapacityFill.classList.toggle('full', cubetasUsed === CUBETAS_PER_GAVETA);

    if (cubetasUsed === 0) {
      els.builderCapacityStatus.textContent = `Espacio disponible: ${CUBETAS_PER_GAVETA} cubetas`;
      els.builderCapacityStatus.classList.remove('full');
    } else if (cubetasUsed === CUBETAS_PER_GAVETA) {
      els.builderCapacityStatus.textContent = `Gaveta completa (${formatNumber(totalEggs)} huevos)`;
      els.builderCapacityStatus.classList.add('full');
    } else {
      els.builderCapacityStatus.textContent = `Disponible: ${remaining} ${remaining === 1 ? 'cubeta' : 'cubetas'} (${formatNumber(totalEggs)} huevos agregados)`;
      els.builderCapacityStatus.classList.remove('full');
    }

    els.btnSaveMixedGaveta.disabled = builderDraft.length === 0;

    if (builderDraft.length === 0) {
      els.builderItemsList.innerHTML = '<div class="empty-entries">Agrega cubetas o huevos sueltos para armar esta gaveta.</div>';
      return;
    }

    els.builderItemsList.innerHTML = builderDraft.map((it, idx) => {
      const meta = CODE_MAP.get(it.code);
      const eggs = unitToEggs(it.unit, it.quantity);
      const cubs = itemCubetasUsed(it.unit, it.quantity);
      const unitWord = it.quantity === 1
        ? UNIT_LABELS[it.unit].singular
        : UNIT_LABELS[it.unit].plural;

      return `
        <div class="entry-item" data-builder-idx="${idx}">
          <div class="entry-item-info">
            <div class="entry-item-title">
              <span>${it.quantity} ${unitWord}</span>
              <span class="entry-code-tag">${it.code}</span>
            </div>
            <div class="entry-item-sub">
              ${meta ? meta.short : ''} &bull; ${formatNumber(eggs)} huevos (${cubs} ${cubs === 1 ? 'cubeta' : 'cubetas'})
            </div>
          </div>
          <div class="entry-item-actions">
            <button type="button" class="btn-icon" data-baction="dec" title="Restar 1">-</button>
            <button type="button" class="btn-icon" data-baction="inc" title="Sumar 1">+</button>
            <button type="button" class="btn-icon delete" data-baction="del" title="Quitar">&times;</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function computeReport() {
    const codeEggsAssigned = new Map();
    const codeCubetasAssigned = new Map();
    const codeEggsUnassigned = new Map();

    function addAssigned(code, eggs, cubetas) {
      codeEggsAssigned.set(code, (codeEggsAssigned.get(code) || 0) + eggs);
      codeCubetasAssigned.set(code, (codeCubetasAssigned.get(code) || 0) + cubetas);
    }

    function addUnassigned(code, eggs) {
      codeEggsUnassigned.set(code, (codeEggsUnassigned.get(code) || 0) + eggs);
    }

    // 1. Gavetas mixtas creadas explícitamente
    const mixedSummaries = [];
    for (const mg of state.mixedGavetas) {
      let cubetasPerGaveta = 0;
      let eggsPerGaveta = 0;
      for (const it of mg.items) {
        const eggs = unitToEggs(it.unit, it.quantity);
        const cubs = itemCubetasUsed(it.unit, it.quantity);
        cubetasPerGaveta += cubs;
        eggsPerGaveta += eggs;
        addAssigned(it.code, eggs * mg.count, cubs * mg.count);
      }

      mixedSummaries.push({
        id: mg.id,
        count: mg.count,
        cubetasPerGaveta,
        totalCubetas: cubetasPerGaveta * mg.count,
        totalEggs: eggsPerGaveta * mg.count,
        isComplete: cubetasPerGaveta === CUBETAS_PER_GAVETA,
        recipeText: describeMixedItems(mg.items)
      });
    }

    // 2. Entradas regulares por unidad
    let fullSingleGavetas = 0;
    for (const entry of state.entries) {
      if (!CODE_MAP.has(entry.code) || entry.quantity <= 0) continue;
      if (entry.unit === 'gaveta') {
        fullSingleGavetas += entry.quantity;
        addAssigned(entry.code, entry.quantity * EGGS_PER_GAVETA, entry.quantity * CUBETAS_PER_GAVETA);
      } else {
        addUnassigned(entry.code, unitToEggs(entry.unit, entry.quantity));
      }
    }

    // Cubetas provenientes de entradas sueltas/cubetas fuera de gavetas armadas
    let unassignedCubetasTotal = 0;
    for (const [, eggs] of codeEggsUnassigned.entries()) {
      unassignedCubetasTotal += Math.ceil(eggs / EGGS_PER_CUBETA);
    }
    const autoFullFromUnassigned = Math.floor(unassignedCubetasTotal / CUBETAS_PER_GAVETA);
    const remainderCubetas = unassignedCubetasTotal % CUBETAS_PER_GAVETA;
    const totalFullStandardGavetas = fullSingleGavetas + autoFullFromUnassigned;

    // 3. Desglose consolidado por código
    const byCode = [];
    for (const meta of EGG_CODES) {
      const assignedEggs = codeEggsAssigned.get(meta.code) || 0;
      const unassignedEggs = codeEggsUnassigned.get(meta.code) || 0;
      const totalEggs = assignedEggs + unassignedEggs;
      if (totalEggs <= 0) continue;

      const assignedCubs = codeCubetasAssigned.get(meta.code) || 0;
      const unassignedCubs = Math.ceil(unassignedEggs / EGGS_PER_CUBETA);
      const cubetas = assignedCubs + unassignedCubs;
      const gavetasCompletas = Math.floor(cubetas / CUBETAS_PER_GAVETA);
      const cubetasSueltas = cubetas % CUBETAS_PER_GAVETA;

      const gavetasDisplay = cubetasSueltas > 0
        ? (gavetasCompletas > 0 ? `${gavetasCompletas} (+${cubetasSueltas} cub.)` : `0 (+${cubetasSueltas} cub.)`)
        : gavetasCompletas;

      byCode.push({
        code: meta.code,
        description: meta.description,
        huevos: totalEggs,
        cubetas,
        gavetasCompletas,
        cubetasSueltas,
        gavetasDisplay
      });
    }

    const totalHuevos = byCode.reduce((sum, r) => sum + r.huevos, 0);
    const totalCubetas = byCode.reduce((sum, r) => sum + r.cubetas, 0);

    // 4. Totales físicos de gavetas
    const completeMixedCount = mixedSummaries
      .filter((m) => m.isComplete)
      .reduce((sum, m) => sum + m.count, 0);
    const incompleteMixedCount = mixedSummaries
      .filter((m) => !m.isComplete)
      .reduce((sum, m) => sum + m.count, 0);

    const gavetasCompletas = totalFullStandardGavetas + completeMixedCount;
    const gavetasIncompletas = incompleteMixedCount + (remainderCubetas > 0 ? 1 : 0);
    const totalGavetasFisicas = gavetasCompletas + gavetasIncompletas;

    // Texto compacto para la columna/banner de gavetas totales
    let gavetasTotalLabel;
    if (gavetasIncompletas === 0) {
      gavetasTotalLabel = formatNumber(gavetasCompletas);
    } else if (incompleteMixedCount === 0 && remainderCubetas > 0) {
      gavetasTotalLabel = `${formatNumber(gavetasCompletas)} (+${remainderCubetas} cub.)`;
    } else {
      gavetasTotalLabel = `${formatNumber(totalGavetasFisicas)} (${gavetasCompletas} comp. + ${gavetasIncompletas} inc.)`;
    }

    return {
      fechaIso: state.fecha,
      fechaFormatted: formatDateDisplay(state.fecha),
      persona: state.persona.trim(),
      transportista: state.transportista.trim(),
      byCode,
      totalHuevos,
      totalCubetas,
      totalFullStandardGavetas,
      mixedSummaries,
      remainderCubetas,
      gavetasCompletas,
      gavetasIncompletas,
      totalGavetasFisicas,
      gavetasTotalLabel,
      catalog: EGG_CODES
    };
  }

  function updateConversionPreview() {
    const unit = els.selectUnidad.value;
    const qty = Math.max(0, Math.floor(Number(els.inputCantidad.value) || 0));
    const eggs = unitToEggs(unit, qty);

    if (qty <= 0) {
      els.liveConversionPreview.innerHTML = 'Ingresa una cantidad mayor a 0.';
      return;
    }

    if (unit === 'gaveta') {
      const cubetas = qty * CUBETAS_PER_GAVETA;
      els.liveConversionPreview.innerHTML =
        `Equivale a <strong>${formatNumber(eggs)} huevos</strong> (${formatNumber(cubetas)} cubetas)`;
    } else if (unit === 'cubeta') {
      els.liveConversionPreview.innerHTML =
        `Equivale a <strong>${formatNumber(eggs)} huevos</strong> (${qty} ${qty === 1 ? 'cubeta' : 'cubetas'})`;
    } else {
      const cubetas = Math.ceil(eggs / EGGS_PER_CUBETA);
      els.liveConversionPreview.innerHTML =
        `Equivale a <strong>${formatNumber(eggs)} huevos</strong> (se envía en <strong>${cubetas} ${cubetas === 1 ? 'cubeta' : 'cubetas'}</strong>)`;
    }
  }

  function renderEntriesList() {
    const totalMovements = state.mixedGavetas.length + state.entries.length;
    els.entriesBadge.textContent = String(totalMovements);

    if (totalMovements === 0) {
      els.entriesList.innerHTML = '<div class="empty-entries">Aún no has agregado huevos al cargue.</div>';
      return;
    }

    const mixedHtml = state.mixedGavetas.map((mg) => {
      const cubsEach = mg.items.reduce((s, it) => s + itemCubetasUsed(it.unit, it.quantity), 0);
      const eggsEach = mg.items.reduce((s, it) => s + unitToEggs(it.unit, it.quantity), 0);
      const totalEggs = eggsEach * mg.count;
      const totalCubs = cubsEach * mg.count;
      const label = mg.count === 1 ? '1 Gaveta Mixta' : `${mg.count} Gavetas Mixtas`;
      const statusBadge = cubsEach === CUBETAS_PER_GAVETA ? `${cubsEach}/12 cub.` : `${cubsEach}/12 inc.`;

      return `
        <div class="entry-item" data-kind="mixed" data-id="${mg.id}">
          <div class="entry-item-info">
            <div class="entry-item-title">
              <span>${label}</span>
              <span class="entry-code-tag mixed">${statusBadge}</span>
            </div>
            <div class="entry-item-sub">
              ${describeMixedItems(mg.items)} &bull; ${formatNumber(totalEggs)} huevos (${totalCubs} cubetas)
            </div>
          </div>
          <div class="entry-item-actions">
            <button type="button" class="btn-icon" data-action="dec" title="Restar 1">-</button>
            <button type="button" class="btn-icon" data-action="inc" title="Sumar 1">+</button>
            <button type="button" class="btn-icon delete" data-action="del" title="Eliminar">&times;</button>
          </div>
        </div>
      `;
    }).join('');

    const regularHtml = state.entries.map((entry) => {
      const meta = CODE_MAP.get(entry.code);
      const eggs = unitToEggs(entry.unit, entry.quantity);
      const unitWord = entry.quantity === 1
        ? UNIT_LABELS[entry.unit].singular
        : UNIT_LABELS[entry.unit].plural;
      const cubetasEst = Math.ceil(eggs / EGGS_PER_CUBETA);

      return `
        <div class="entry-item" data-kind="unit" data-id="${entry.id}">
          <div class="entry-item-info">
            <div class="entry-item-title">
              <span>${entry.quantity} ${unitWord}</span>
              <span class="entry-code-tag">${entry.code}</span>
            </div>
            <div class="entry-item-sub">
              ${meta ? meta.short : ''} &bull; ${formatNumber(eggs)} huevos (${cubetasEst} ${cubetasEst === 1 ? 'cubeta' : 'cubetas'})
            </div>
          </div>
          <div class="entry-item-actions">
            <button type="button" class="btn-icon" data-action="dec" title="Restar 1">-</button>
            <button type="button" class="btn-icon" data-action="inc" title="Sumar 1">+</button>
            <button type="button" class="btn-icon delete" data-action="del" title="Eliminar">&times;</button>
          </div>
        </div>
      `;
    }).join('');

    els.entriesList.innerHTML = mixedHtml + regularHtml;
  }

  function renderSheet() {
    const report = computeReport();

    els.sheetFecha.textContent = report.fechaFormatted;
    els.sheetPersona.textContent = report.persona;
    els.sheetTransportista.textContent = report.transportista;

    els.sheetTotalHuevos.textContent = formatNumber(report.totalHuevos);
    els.sheetTotalCubetas.textContent = formatNumber(report.totalCubetas);
    els.sheetTotalGavetas.textContent = report.gavetasTotalLabel;

    // Tabla 1: Desglose por código
    if (report.byCode.length === 0) {
      els.desgloseBody.innerHTML = `
        <tr class="empty-row">
          <td colspan="5">No hay huevos registrados en este envío.</td>
        </tr>
      `;
    } else {
      els.desgloseBody.innerHTML = report.byCode.map((row) => `
        <tr>
          <td class="text-center"><strong>${row.code}</strong></td>
          <td>${row.description}</td>
          <td class="text-center">${row.gavetasDisplay}</td>
          <td class="text-center">${formatNumber(row.cubetas)}</td>
          <td class="text-center">${formatNumber(row.huevos)}</td>
        </tr>
      `).join('');
    }

    els.footTotalGavetas.textContent = report.gavetasTotalLabel;
    els.footTotalCubetas.textContent = formatNumber(report.totalCubetas);
    els.footTotalHuevos.textContent = formatNumber(report.totalHuevos);

    // Tabla 2: Resumen de gavetas
    const gavetasRows = [];

    if (report.totalFullStandardGavetas > 0 || (report.mixedSummaries.length === 0 && report.remainderCubetas === 0)) {
      gavetasRows.push(`
        <tr>
          <td>Gavetas de 12 cubetas (Completa)</td>
          <td class="text-center">${formatNumber(report.totalFullStandardGavetas)}</td>
          <td class="text-center">${CUBETAS_PER_GAVETA}</td>
          <td class="text-center">${formatNumber(report.totalFullStandardGavetas * CUBETAS_PER_GAVETA)}</td>
        </tr>
      `);
    }

    for (const mg of report.mixedSummaries) {
      const tipoLabel = mg.isComplete
        ? `Gaveta Mixta de 12 cubetas (Completa): ${mg.recipeText}`
        : `Gaveta Mixta (Incompleta): ${mg.recipeText}`;
      gavetasRows.push(`
        <tr>
          <td>${tipoLabel}</td>
          <td class="text-center">${formatNumber(mg.count)}</td>
          <td class="text-center">${mg.cubetasPerGaveta}</td>
          <td class="text-center">${formatNumber(mg.totalCubetas)}</td>
        </tr>
      `);
    }

    if (report.remainderCubetas > 0) {
      gavetasRows.push(`
        <tr>
          <td>Gaveta adicional / Cubetas sueltas (Incompleta)</td>
          <td class="text-center">1</td>
          <td class="text-center">${report.remainderCubetas}</td>
          <td class="text-center">${report.remainderCubetas}</td>
        </tr>
      `);
    }

    els.resumenGavetasBody.innerHTML = gavetasRows.join('');
    els.resumenTotalGavetas.textContent = report.gavetasIncompletas > 0
      ? `${formatNumber(report.totalGavetasFisicas)} (${report.gavetasCompletas} comp. + ${report.gavetasIncompletas} inc.)`
      : formatNumber(report.gavetasCompletas);
    els.resumenTotalCubetas.textContent = formatNumber(report.totalCubetas);
  }

  function renderAll() {
    els.inputFecha.value = state.fecha;
    els.inputPersona.value = state.persona;
    els.inputTransportista.value = state.transportista;
    renderBuilder();
    renderEntriesList();
    renderSheet();
    saveState();
  }

  function setMode(mode) {
    const isUnit = mode === 'unit';
    els.tabUnitMode.classList.toggle('active', isUnit);
    els.tabUnitMode.setAttribute('aria-selected', String(isUnit));
    els.tabGavetaMode.classList.toggle('active', !isUnit);
    els.tabGavetaMode.setAttribute('aria-selected', String(!isUnit));

    els.eggEntryForm.classList.toggle('hidden', !isUnit);
    els.gavetaBuilderPanel.classList.toggle('hidden', isUnit);
  }

  function bindEvents() {
    els.inputFecha.addEventListener('change', () => {
      state.fecha = els.inputFecha.value;
      renderSheet();
      saveState();
    });

    els.inputPersona.addEventListener('input', () => {
      state.persona = els.inputPersona.value;
      renderSheet();
      saveState();
    });

    els.inputTransportista.addEventListener('input', () => {
      state.transportista = els.inputTransportista.value;
      renderSheet();
      saveState();
    });

    // Pestañas
    els.tabUnitMode.addEventListener('click', () => setMode('unit'));
    els.tabGavetaMode.addEventListener('click', () => setMode('gaveta'));

    // Modo 1: Agregar por unidad
    els.selectUnidad.addEventListener('change', updateConversionPreview);
    els.inputCantidad.addEventListener('input', updateConversionPreview);

    els.eggEntryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = els.selectCodigo.value;
      const unit = els.selectUnidad.value;
      const quantity = Math.floor(Number(els.inputCantidad.value) || 0);

      if (!CODE_MAP.has(code) || quantity <= 0) {
        return;
      }

      const existing = state.entries.find((item) => item.code === code && item.unit === unit);
      if (existing) {
        existing.quantity += quantity;
      } else {
        state.entries.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          code,
          unit,
          quantity
        });
      }

      els.inputCantidad.value = '1';
      updateConversionPreview();
      renderAll();
    });

    // Modo 2: Constructor de gaveta mixta
    els.builderUnidad.addEventListener('change', () => {
      const { remaining } = computeBuilderTotals();
      if (els.builderUnidad.value === 'cubeta') {
        els.builderCantidad.value = String(Math.max(1, Math.min(6, remaining || 1)));
      } else {
        els.builderCantidad.value = '15';
      }
    });

    els.gavetaItemForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = els.builderCodigo.value;
      const unit = els.builderUnidad.value;
      const quantity = Math.floor(Number(els.builderCantidad.value) || 0);

      if (!CODE_MAP.has(code) || quantity <= 0) return;

      const { cubetasUsed } = computeBuilderTotals();
      const existingIdx = builderDraft.findIndex((it) => it.code === code && it.unit === unit);

      let newTotalCubetas;
      if (existingIdx !== -1) {
        const prevCubs = itemCubetasUsed(builderDraft[existingIdx].unit, builderDraft[existingIdx].quantity);
        const nextCubs = itemCubetasUsed(unit, builderDraft[existingIdx].quantity + quantity);
        newTotalCubetas = cubetasUsed - prevCubs + nextCubs;
      } else {
        newTotalCubetas = cubetasUsed + itemCubetasUsed(unit, quantity);
      }

      if (newTotalCubetas > CUBETAS_PER_GAVETA) {
        const libre = Math.max(0, CUBETAS_PER_GAVETA - cubetasUsed);
        window.alert(`Una gaveta solo tiene capacidad para 12 cubetas. Espacio disponible actual: ${libre} ${libre === 1 ? 'cubeta' : 'cubetas'}.`);
        return;
      }

      if (existingIdx !== -1) {
        builderDraft[existingIdx].quantity += quantity;
      } else {
        builderDraft.push({ code, unit, quantity });
      }

      const after = computeBuilderTotals();
      if (els.builderUnidad.value === 'cubeta' && after.remaining > 0) {
        els.builderCantidad.value = String(after.remaining);
      }

      renderBuilder();
    });

    els.builderItemsList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-baction]');
      if (!btn) return;
      const row = btn.closest('.entry-item');
      if (!row) return;
      const idx = Number(row.dataset.builderIdx);
      if (Number.isNaN(idx) || !builderDraft[idx]) return;

      const action = btn.dataset.baction;
      if (action === 'inc') {
        const { cubetasUsed } = computeBuilderTotals();
        const prevCubs = itemCubetasUsed(builderDraft[idx].unit, builderDraft[idx].quantity);
        const nextCubs = itemCubetasUsed(builderDraft[idx].unit, builderDraft[idx].quantity + 1);
        if (cubetasUsed - prevCubs + nextCubs > CUBETAS_PER_GAVETA) {
          window.alert('La gaveta ya alcanzó su capacidad máxima de 12 cubetas.');
          return;
        }
        builderDraft[idx].quantity += 1;
      } else if (action === 'dec') {
        if (builderDraft[idx].quantity > 1) {
          builderDraft[idx].quantity -= 1;
        } else {
          builderDraft.splice(idx, 1);
        }
      } else if (action === 'del') {
        builderDraft.splice(idx, 1);
      }

      renderBuilder();
    });

    els.btnClearBuilder.addEventListener('click', () => {
      builderDraft = [];
      els.builderGavetaCount.value = '1';
      els.builderCantidad.value = els.builderUnidad.value === 'cubeta' ? '6' : '15';
      renderBuilder();
    });

    els.btnSaveMixedGaveta.addEventListener('click', () => {
      if (builderDraft.length === 0) return;
      const count = Math.max(1, Math.floor(Number(els.builderGavetaCount.value) || 1));

      // Ordenar ítems según el orden oficial del catálogo para agrupar recetas idénticas
      const normalizedItems = builderDraft
        .map((it) => ({ ...it }))
        .sort((a, b) => (CODE_MAP.get(a.code)?.order ?? 0) - (CODE_MAP.get(b.code)?.order ?? 0));

      const signature = JSON.stringify(normalizedItems);
      const sameRecipe = state.mixedGavetas.find((mg) => JSON.stringify(mg.items) === signature);

      if (sameRecipe) {
        sameRecipe.count += count;
      } else {
        state.mixedGavetas.push({
          id: `mg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          count,
          items: normalizedItems
        });
      }

      builderDraft = [];
      els.builderGavetaCount.value = '1';
      els.builderCantidad.value = els.builderUnidad.value === 'cubeta' ? '6' : '15';
      renderAll();
    });

    // Acciones en la lista de movimientos (tanto mixtas como por unidad)
    els.entriesList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const itemEl = btn.closest('.entry-item');
      if (!itemEl) return;

      const kind = itemEl.dataset.kind;
      const id = itemEl.dataset.id;
      const action = btn.dataset.action;

      if (kind === 'mixed') {
        const idx = state.mixedGavetas.findIndex((x) => x.id === id);
        if (idx === -1) return;
        if (action === 'inc') {
          state.mixedGavetas[idx].count += 1;
        } else if (action === 'dec') {
          if (state.mixedGavetas[idx].count > 1) {
            state.mixedGavetas[idx].count -= 1;
          } else {
            state.mixedGavetas.splice(idx, 1);
          }
        } else if (action === 'del') {
          state.mixedGavetas.splice(idx, 1);
        }
      } else {
        const idx = state.entries.findIndex((x) => x.id === id);
        if (idx === -1) return;
        if (action === 'inc') {
          state.entries[idx].quantity += 1;
        } else if (action === 'dec') {
          if (state.entries[idx].quantity > 1) {
            state.entries[idx].quantity -= 1;
          } else {
            state.entries.splice(idx, 1);
          }
        } else if (action === 'del') {
          state.entries.splice(idx, 1);
        }
      }

      renderAll();
    });

    els.btnLoadExample.addEventListener('click', () => {
      state.fecha = state.fecha || getTodayIso();
      state.entries = [
        { id: 'ex_1', code: 'HV',   unit: 'gaveta', quantity: 4 },
        { id: 'ex_2', code: 'PA',   unit: 'gaveta', quantity: 2 },
        { id: 'ex_3', code: 'XN',   unit: 'gaveta', quantity: 1 },
        { id: 'ex_4', code: 'HMV',  unit: 'gaveta', quantity: 2 },
        { id: 'ex_5', code: '2 PV', unit: 'gaveta', quantity: 1 },
        { id: 'ex_6', code: 'PN',   unit: 'gaveta', quantity: 1 },
        { id: 'ex_7', code: 'HAZ',  unit: 'gaveta', quantity: 1 }
      ];
      state.mixedGavetas = [];
      renderAll();
    });

    els.btnClearAll.addEventListener('click', () => {
      const hasData = state.entries.length > 0 || state.mixedGavetas.length > 0;
      if (hasData && !window.confirm('¿Deseas limpiar todos los registros del envío actual?')) {
        return;
      }
      state.entries = [];
      state.mixedGavetas = [];
      state.persona = '';
      state.transportista = '';
      state.fecha = getTodayIso();
      builderDraft = [];
      renderAll();
    });

    els.btnPrintPdf.addEventListener('click', () => {
      window.print();
    });

    els.btnExportExcel.addEventListener('click', () => {
      const report = computeReport();
      const safeDate = (report.fechaIso || getTodayIso()).replace(/[^0-9-]/g, '');
      const filename = `SCALAM_Registro_Huevos_${safeDate}.xlsx`;
      window.ScalamXlsx.exportReportToXlsx(report, filename);
    });
  }

  // Inicialización
  populateDropdownAndCatalog();
  loadState();
  bindEvents();
  updateConversionPreview();
  renderAll();
})();
