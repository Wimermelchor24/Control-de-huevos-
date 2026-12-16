/**
 * Generador nativo de archivos Excel (.xlsx) sin dependencias externas.
 * Crea un archivo OpenXML válido (ZIP sin compresión + XML de hoja con estilos).
 */
(function (global) {
  'use strict';

  const CRC_TABLE = (function () {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colName(colIdx) {
    let n = colIdx + 1;
    let name = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      name = String.fromCharCode(65 + rem) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  function cellRef(row1Based, col0Based) {
    return colName(col0Based) + String(row1Based);
  }

  function createUncompressedZip(files) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = typeof file.content === 'string'
        ? encoder.encode(file.content)
        : file.content;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes + filename)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true); // signature
      lv.setUint16(4, 20, true);         // version needed
      lv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
      lv.setUint16(8, 0, true);          // compression: STORE (0)
      lv.setUint16(10, 0, true);         // mod time
      lv.setUint16(12, 0x5421, true);    // mod date
      lv.setUint32(14, crc, true);       // crc32
      lv.setUint32(18, size, true);      // compressed size
      lv.setUint32(22, size, true);      // uncompressed size
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);         // extra len
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      // Central directory header (46 bytes + filename)
      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true); // signature
      cv.setUint16(4, 20, true);         // version made by
      cv.setUint16(6, 20, true);         // version needed
      cv.setUint16(8, 0x0800, true);     // UTF-8 flag
      cv.setUint16(10, 0, true);         // compression: STORE
      cv.setUint16(12, 0, true);         // mod time
      cv.setUint16(14, 0x5421, true);    // mod date
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);    // local header offset
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) {
      out.set(p, pos);
      pos += p.length;
    }
    for (const p of centralParts) {
      out.set(p, pos);
      pos += p.length;
    }
    out.set(eocd, pos);
    return out;
  }

  function buildStylesXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0"/>
  </numFmts>
  <fonts count="7">
    <font><sz val="10"/><color rgb="FF111827"/><name val="Calibri"/></font>
    <font><b/><sz val="16"/><color rgb="FF1B3252"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><color rgb="FF1F2937"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF111827"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><color rgb="FF13253E"/><name val="Calibri"/></font>
    <font><sz val="9"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B3252"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F1"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE4ECF4"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF64748B"/></left>
      <right style="thin"><color rgb="FF64748B"/></right>
      <top style="thin"><color rgb="FF64748B"/></top>
      <bottom style="thin"><color rgb="FF64748B"/></bottom>
    </border>
    <border>
      <left style="medium"><color rgb="FF1B3252"/></left>
      <right style="medium"><color rgb="FF1B3252"/></right>
      <top style="medium"><color rgb="FF1B3252"/></top>
      <bottom style="medium"><color rgb="FF1B3252"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="14">
    <!-- 0: Default -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <!-- 1: Company title -->
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 2: Subtitle -->
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 3: Meta bold left -->
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 4: Summary banner main -->
    <xf numFmtId="0" fontId="5" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 5: Summary banner sub -->
    <xf numFmtId="0" fontId="0" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 6: Navy section banner -->
    <xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 7: Table column header -->
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 8: Data text left -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <!-- 9: Data text center -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 10: Data integer center -->
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 11: Totals text -->
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <!-- 12: Totals integer center -->
    <xf numFmtId="164" fontId="3" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 13: Catalog item -->
    <xf numFmtId="0" fontId="6" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
  }

  function buildSheetXml(report) {
    const rows = [];
    const merges = [];

    function addRow(rowNum, height, cells) {
      const cellsXml = cells.map((c) => {
        const ref = cellRef(rowNum, c.col);
        const sAttr = ` s="${c.style}"`;
        if (c.formula !== undefined) {
          return `<c r="${ref}"${sAttr}><f>${escapeXml(c.formula)}</f><v>${c.value}</v></c>`;
        }
        if (typeof c.value === 'number') {
          return `<c r="${ref}"${sAttr}><v>${c.value}</v></c>`;
        }
        return `<c r="${ref}"${sAttr} t="inlineStr"><is><t>${escapeXml(c.value)}</t></is></c>`;
      }).join('');
      const htAttr = height ? ` ht="${height}" customHeight="1"` : '';
      rows.push(`<row r="${rowNum}"${htAttr}>${cellsXml}</row>`);
    }

    function addMergedRow(rowNum, height, startCol, endCol, value, style) {
      const cells = [];
      for (let c = startCol; c <= endCol; c++) {
        cells.push({ col: c, value: c === startCol ? value : '', style });
      }
      addRow(rowNum, height, cells);
      if (endCol > startCol) {
        merges.push(`${cellRef(rowNum, startCol)}:${cellRef(rowNum, endCol)}`);
      }
    }

    let r = 1;
    // Encabezado
    addMergedRow(r, 26, 0, 4, 'SCALAM - GRANJA AVÍCOLA', 1); r++;
    addMergedRow(r, 20, 0, 4, 'REGISTRO DE ENVÍO DE HUEVOS', 2); r++;
    r++; // espacio

    // Metadatos
    addRow(r, 20, [
      { col: 0, value: `FECHA: ${report.fechaFormatted || ''}`, style: 3 },
      { col: 1, value: `PERSONA A CARGO (Envío): ${report.persona || ''}`, style: 3 },
      { col: 2, value: '', style: 3 },
      { col: 3, value: `TRANSPORTISTA (Transporte): ${report.transportista || ''}`, style: 3 },
      { col: 4, value: '', style: 3 }
    ]);
    merges.push(`B${r}:C${r}`);
    merges.push(`D${r}:E${r}`);
    r += 2;

    // Banner Total General
    const formattedEggs = report.totalHuevos.toLocaleString('en-US');
    const gavetasTxt = report.gavetasTotalLabel || String(report.gavetasCompletas);
    addMergedRow(r, 22, 0, 4, `TOTAL GENERAL ENVIADO: ${formattedEggs} HUEVOS`, 4); r++;
    addMergedRow(
      r,
      19,
      0,
      4,
      `Total Gavetas: ${gavetasTxt}  |  Total Cubetas: ${report.totalCubetas}  |  (Capacidad: 30 huevos por cubeta / 12 cubetas por gaveta)`,
      5
    );
    r += 2;

    // Tabla 1: Desglose de envío por código
    addMergedRow(r, 22, 0, 4, 'DESGLOSE DE ENVÍO POR CÓDIGO', 6); r++;
    addRow(r, 22, [
      { col: 0, value: 'CÓDIGO', style: 7 },
      { col: 1, value: 'DESCRIPCIÓN DEL LOTE / DETALLE', style: 7 },
      { col: 2, value: 'GAVETAS', style: 7 },
      { col: 3, value: 'CUBETAS', style: 7 },
      { col: 4, value: 'CANT. HUEVOS', style: 7 }
    ]);
    r++;

    const dataStartRow = r;
    if (report.byCode.length === 0) {
      addMergedRow(r, 20, 0, 4, 'Sin registros', 9);
      r++;
    } else {
      for (const item of report.byCode) {
        addRow(r, 19, [
          { col: 0, value: item.code, style: 9 },
          { col: 1, value: item.description, style: 8 },
          { col: 2, value: item.gavetasDisplay, style: typeof item.gavetasDisplay === 'number' ? 10 : 9 },
          { col: 3, value: item.cubetas, style: 10 },
          { col: 4, value: item.huevos, style: 10 }
        ]);
        r++;
      }
    }
    const dataEndRow = r - 1;

    // Fila de Totales Tabla 1
    const totalGavetasCell = report.gavetasIncompletas === 0
      ? report.gavetasCompletas
      : report.gavetasTotalLabel;
    addRow(r, 20, [
      { col: 0, value: 'TOTALES', style: 7 },
      { col: 1, value: 'Total General', style: 11 },
      { col: 2, value: totalGavetasCell, style: 12 },
      {
        col: 3,
        value: report.totalCubetas,
        formula: report.byCode.length > 0 ? `SUM(D${dataStartRow}:D${dataEndRow})` : undefined,
        style: 12
      },
      {
        col: 4,
        value: report.totalHuevos,
        formula: report.byCode.length > 0 ? `SUM(E${dataStartRow}:E${dataEndRow})` : undefined,
        style: 12
      }
    ]);
    r += 2;

    // Tabla 2: Resumen de gavetas
    addMergedRow(r, 22, 0, 4, 'RESUMEN DE GAVETAS', 6); r++;
    addRow(r, 24, [
      { col: 0, value: 'TIPO DE GAVETA', style: 7 },
      { col: 1, value: '', style: 7 },
      { col: 2, value: 'CANTIDAD', style: 7 },
      { col: 3, value: 'CUBETAS POR GAVETA', style: 7 },
      { col: 4, value: 'TOTAL CUBETAS', style: 7 }
    ]);
    merges.push(`A${r}:B${r}`);
    r++;

    // Fila gavetas completas estándar
    if (report.totalFullStandardGavetas > 0 || (report.mixedSummaries.length === 0 && report.remainderCubetas === 0)) {
      addRow(r, 19, [
        { col: 0, value: 'Gavetas de 12 cubetas (Completa)', style: 8 },
        { col: 1, value: '', style: 8 },
        { col: 2, value: report.totalFullStandardGavetas, style: 10 },
        { col: 3, value: 12, style: 10 },
        { col: 4, value: report.totalFullStandardGavetas * 12, style: 10 }
      ]);
      merges.push(`A${r}:B${r}`);
      r++;
    }

    // Filas de gavetas mixtas armadas
    for (const mg of report.mixedSummaries) {
      const tipoLabel = mg.isComplete
        ? `Gaveta Mixta de 12 cubetas (Completa): ${mg.recipeText}`
        : `Gaveta Mixta (Incompleta): ${mg.recipeText}`;
      addRow(r, 20, [
        { col: 0, value: tipoLabel, style: 8 },
        { col: 1, value: '', style: 8 },
        { col: 2, value: mg.count, style: 10 },
        { col: 3, value: mg.cubetasPerGaveta, style: 10 },
        { col: 4, value: mg.totalCubetas, style: 10 }
      ]);
      merges.push(`A${r}:B${r}`);
      r++;
    }

    if (report.remainderCubetas > 0) {
      addRow(r, 19, [
        { col: 0, value: 'Gaveta adicional / Cubetas sueltas (Incompleta)', style: 8 },
        { col: 1, value: '', style: 8 },
        { col: 2, value: 1, style: 10 },
        { col: 3, value: report.remainderCubetas, style: 10 },
        { col: 4, value: report.remainderCubetas, style: 10 }
      ]);
      merges.push(`A${r}:B${r}`);
      r++;
    }

    const totalGavetasResumen = report.gavetasIncompletas > 0
      ? `${report.totalGavetasFisicas} (${report.gavetasCompletas} comp. + ${report.gavetasIncompletas} inc.)`
      : report.gavetasCompletas;
    addRow(r, 20, [
      { col: 0, value: 'Total Gavetas en Envío', style: 11 },
      { col: 1, value: '', style: 11 },
      { col: 2, value: totalGavetasResumen, style: 12 },
      { col: 3, value: '-', style: 7 },
      { col: 4, value: report.totalCubetas, style: 12 }
    ]);
    merges.push(`A${r}:B${r}`);
    r += 2;

    // Tabla 3: Catálogo de códigos de clasificación
    addMergedRow(r, 20, 0, 4, 'CATÁLOGO DE CÓDIGOS DE CLASIFICACIÓN', 7); r++;
    for (let i = 0; i < report.catalog.length; i += 4) {
      const c0 = report.catalog[i];
      const c1 = report.catalog[i + 1];
      const c2 = report.catalog[i + 2];
      const c3 = report.catalog[i + 3];
      addRow(r, 18, [
        { col: 0, value: c0 ? `${c0.code}: ${c0.short}` : '', style: 13 },
        { col: 1, value: c1 ? `${c1.code}: ${c1.short}` : '', style: 13 },
        { col: 2, value: c2 ? `${c2.code}: ${c2.short}` : '', style: 13 },
        { col: 3, value: c3 ? `${c3.code}: ${c3.short}` : '', style: 13 },
        { col: 4, value: '', style: 13 }
      ]);
      merges.push(`D${r}:E${r}`);
      r++;
    }

    const mergeCellsXml = merges.length
      ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '';

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr>
    <pageSetUpPr fitToPage="1"/>
  </sheetPr>
  <sheetViews>
    <sheetView workbookViewId="0"/>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>
    <col min="1" max="1" width="16" customWidth="1"/>
    <col min="2" max="2" width="42" customWidth="1"/>
    <col min="3" max="3" width="18" customWidth="1"/>
    <col min="4" max="4" width="20" customWidth="1"/>
    <col min="5" max="5" width="18" customWidth="1"/>
  </cols>
  <sheetData>${rows.join('')}</sheetData>
  ${mergeCellsXml}
  <pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup paperSize="1" orientation="portrait" fitToWidth="1" fitToHeight="1"/>
</worksheet>`;
  }

  function exportReportToXlsx(report, filename) {
    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Registro Envío Huevos" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

    const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const zipBytes = createUncompressedZip([
      { name: '[Content_Types].xml', content: contentTypes },
      { name: '_rels/.rels', content: rootRels },
      { name: 'xl/workbook.xml', content: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', content: workbookRels },
      { name: 'xl/styles.xml', content: buildStylesXml() },
      { name: 'xl/worksheets/sheet1.xml', content: buildSheetXml(report) }
    ]);

    const blob = new Blob([zipBytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  global.ScalamXlsx = {
    exportReportToXlsx
  };
})(window);
