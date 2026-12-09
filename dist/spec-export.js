'use strict';

(() => {
  const encoder = new TextEncoder();
  const bytes = url => Uint8Array.from(atob(url.split(',')[1]), char => char.charCodeAt(0));
  const xml = text => String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
  })[c]);

  function bundle(files, type = 'application/zip') {
    const table = Uint32Array.from({length:256}, (_, value) => {
      for (let i = 0; i < 8; i++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
      return value;
    });
    const record = (length, fields) => {
      const view = new DataView(new ArrayBuffer(length));
      for (const [position, value, width] of fields) {
        if (width === 4) view.setUint32(position, value, true);
        else view.setUint16(position, value, true);
      }
      return view.buffer;
    };
    const local = [], central = [];
    let offset = 0, centralSize = 0;
    for (const [path, data] of Object.entries(files)) {
      const name = encoder.encode(path);
      const content = typeof data === 'string' ? encoder.encode(data) : data;
      let crc = -1;
      for (const byte of content) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
      crc ^= -1;
      local.push(record(30, [[0,0x04034b50,4],[4,20],[6,2048],[12,33],[14,crc,4],[18,content.length,4],[22,content.length,4],[26,name.length]]), name, content);
      central.push(record(46, [[0,0x02014b50,4],[4,20],[6,20],[8,2048],[14,33],[16,crc,4],[20,content.length,4],[24,content.length,4],[28,name.length],[42,offset,4]]), name);
      offset += 30 + name.length + content.length;
      centralSize += 46 + name.length;
    }
    const count = central.length / 2;
    return new Blob([...local, ...central, record(22, [[0,0x06054b50,4],[8,count],[10,count],[12,centralSize,4],[16,offset,4]])], {type});
  }

  function pdf(pages) {
    const parts = [];
    const offsets = [0];
    let length = 0;
    const put = value => {
      const data = typeof value === 'string' ? encoder.encode(value) : value;
      parts.push(data);
      length += data.length;
    };
    const object = (id, ...values) => {
      offsets[id] = length;
      put(id + ' 0 obj\n');
      values.forEach(put);
      put('\nendobj\n');
    };
    put('%PDF-1.4\n');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map((_, i) => (i * 3 + 3) + ' 0 R').join(' ') + '] >>');
    pages.forEach((page, i) => {
      const id = i * 3 + 3;
      const image = bytes(page.url);
      const wide = page.width >= page.height;
      const width = page.preset === 'a4p' || page.preset === 'a4l' ? (wide ? 841.89 : 595.28) : page.width * .48;
      const height = page.preset === 'a4p' || page.preset === 'a4l' ? (wide ? 595.28 : 841.89) : page.height * .48;
      const drawing = 'q\n' + width + ' 0 0 ' + height + ' 0 0 cm\n/Im0 Do\nQ\n';
      object(id, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + width + ' ' + height + '] /Resources << /XObject << /Im0 ' + (id+1) + ' 0 R >> >> /Contents ' + (id+2) + ' 0 R >>');
      object(id+1, '<< /Type /XObject /Subtype /Image /Width ' + page.width + ' /Height ' + page.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + image.length + ' >>\nstream\n', image, '\nendstream');
      object(id+2, '<< /Length ' + drawing.length + ' >>\nstream\n', drawing, 'endstream');
    });
    const xref = length;
    put('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
    for (const at of offsets.slice(1)) put(String(at).padStart(10, '0') + ' 00000 n \n');
    put('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts,{type:'application/pdf'});
  }

  async function pptx(pages) {
    const response = await fetch('./ppt-base.json');
    if (!response.ok) throw new Error('规格书模板读取失败');
    const files = await response.json();
    const ns = 'http://schemas.openxmlformats.org';
    const office = ns + '/officeDocument/2006/relationships';
    const presentation = ns + '/presentationml/2006/main';
    const drawing = ns + '/drawingml/2006/main';
    const relationships = items => '<Relationships xmlns="' + ns + '/package/2006/relationships">' + items.map(([id,type,target]) =>
      '<Relationship Id="' + id + '" Type="' + office + '/' + type + '" Target="' + target + '"/>'
    ).join('') + '</Relationships>';
    const isPortrait = pages.every(page => page.height > page.width);
    const cx = isPortrait ? 7560000 : 10692000;
    const cy = isPortrait ? 10692000 : 7560000;
    const prefixes = 'xmlns:p="' + presentation + '" xmlns:a="' + drawing + '" xmlns:r="' + office + '"';
    files['_rels/.rels'] = relationships([['rId1','officeDocument','ppt/presentation.xml']]);
    files['ppt/_rels/presentation.xml.rels'] = relationships([['rId1','slideMaster','slideMasters/slideMaster1.xml'],
      ...pages.map((_, i) => ['rId'+(i+2),'slide','slides/slide'+(i+1)+'.xml'])]);
    files['ppt/presentation.xml'] = '<p:presentation '+prefixes+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+
      pages.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join('')+
      '</p:sldIdLst><p:sldSz cx="'+cx+'" cy="'+cy+'"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
    pages.forEach((page, i) => {
      const n = i + 1;
      const scale = Math.min(cx/page.width,cy/page.height);
      const w = Math.round(scale*page.width), h = Math.round(scale*page.height);
      files['ppt/media/page'+n+'.jpeg'] = bytes(page.url);
      files['ppt/slides/_rels/slide'+n+'.xml.rels'] = relationships([
        ['rId1','slideLayout','../slideLayouts/slideLayout7.xml'],['rId2','image','../media/page'+n+'.jpeg']
      ]);
      files['ppt/slides/slide'+n+'.xml'] = '<p:sld '+prefixes+' showMasterSp="0"><p:cSld><p:spTree>'+
        '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>'+
        '<p:pic><p:nvPicPr><p:cNvPr id="2" name="'+xml(page.name)+'"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>'+
        '<p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>'+
        '<p:spPr><a:xfrm><a:off x="'+Math.round((cx-w)/2)+'" y="'+Math.round((cy-h)/2)+'"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm>'+
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
    });
    const contentTypes = Object.keys(files).filter(name => name.endsWith('.xml')).map(name => {
      const kind = name.split('/').pop().replace(/\d*\.xml$/,'');
      const base = kind === 'theme' ? 'application/vnd.openxmlformats-officedocument.theme+xml' :
        'application/vnd.openxmlformats-officedocument.presentationml.' + kind + (kind === 'presentation' ? '.main' : '') + '+xml';
      return '<Override PartName="/' + name + '" ContentType="' + base + '"/>';
    });
    files['[Content_Types].xml'] = '<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="jpeg" ContentType="image/jpeg"/>'+contentTypes.join('')+'</Types>';
    return bundle(files, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  }

  window.cmfFile = {bytes,bundle,pdf,pptx};
})();
