// Draws laid-out pages (paper.js) into a real PDF with selectable text, by
// reading where the browser put every letter and line. Phones print landscape
// pages unreliably; a file can be sent straight to WhatsApp or email.
import { jsPDF } from "jspdf";
import regular from "../../assets/print/VoltexPrint-Regular.ttf?url";
import bold from "../../assets/print/VoltexPrint-Bold.ttf?url";

const FONT = "VoltexPrint";
const ASCENT = 1854 / (1854 + 434); // Share of a line's box above the baseline.
const PT = 0.75;

async function base64(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not load the PDF font. Check your connection and try again.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

async function picture(svg) {
  const { width, height } = svg.getBoundingClientRect();
  const copy = svg.cloneNode(true);
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(copy.outerHTML)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width * 5;
  canvas.height = height * 5;
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

const rgb = (color) => color.match(/[\d.]+/g).map(Number);

// Page images, for sending as pictures: the same drawing, onto a canvas.
export async function toImages(pages) {
  const scale = 3;
  const canvases = [];
  let pen;
  let font = {};
  const colour = (r, g, b) => `rgb(${r} ${g} ${b})`;
  const logo = new Image();
  logo.src = await picture(pages[0].querySelector("svg"));
  await logo.decode();
  const surface = {
    addPage() {
      const { width, height } = pages[canvases.length].getBoundingClientRect();
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * PT * scale);
      canvas.height = Math.round(height * PT * scale);
      canvases.push(canvas);
      pen = canvas.getContext("2d");
      pen.fillStyle = "white";
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.scale(scale, scale);
    },
    setFillColor(...c) { pen.fillStyle = colour(...c); },
    setDrawColor(...c) { pen.strokeStyle = colour(...c); },
    setLineWidth(width) { pen.lineWidth = width; },
    rect(...box) { pen.fillRect(...box.slice(0, 4)); },
    line(x1, y1, x2, y2) { pen.beginPath(); pen.moveTo(x1, y1); pen.lineTo(x2, y2); pen.stroke(); },
    addImage(_data, _type, ...box) { pen.drawImage(logo, ...box.slice(0, 4)); },
    setFont(_name, weight) { font = { ...font, weight }; },
    setFontSize(size) { font = { ...font, size }; },
    setTextColor(...c) { font = { ...font, colour: colour(...c) }; },
    text(text, x, y, { charSpace }) {
      pen.fillStyle = font.colour;
      pen.font = `${font.weight} ${font.size}px "Voltex Print", Arial, sans-serif`;
      if (!charSpace) return pen.fillText(text, x, y);
      for (const letter of text) { pen.fillText(letter, x, y); x += pen.measureText(letter).width + charSpace; }
    },
  };
  surface.addPage();
  draw(pages, surface);
  return Promise.all(canvases.map((canvas) => new Promise((resolve, reject) => { canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not make the image. Send the PDF instead."))), "image/png"); })));
}

export async function toPdf(pages) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
  const [normal, heavy] = await Promise.all([base64(regular), base64(bold)]);
  doc.addFileToVFS("regular.ttf", normal);
  doc.addFont("regular.ttf", FONT, "normal");
  doc.addFileToVFS("bold.ttf", heavy);
  doc.addFont("bold.ttf", FONT, "bold");
  draw(pages, doc, await picture(pages[0].querySelector("svg")));
  return doc.output("blob");
}

function draw(pages, doc, logo) {
  pages.forEach((page, number) => {
    if (number) doc.addPage();
    const origin = page.getBoundingClientRect();
    const x = (value) => (value - origin.left) * PT;
    const y = (value) => (value - origin.top) * PT;

    for (const element of page.querySelectorAll("*")) {
      const box = element.getBoundingClientRect();
      if (!box.width || element.closest("svg")) continue;
      const style = getComputedStyle(element);
      const [r, g, b, alpha = 1] = rgb(style.backgroundColor);
      if (alpha) { doc.setFillColor(r, g, b); doc.rect(x(box.left), y(box.top), box.width * PT, box.height * PT, "F"); }
      // Table cells share borders, which sit centred on the cell's edge.
      const cell = element.matches("th, td");
      for (const side of ["Top", "Right", "Bottom", "Left"]) {
        const width = parseFloat(style[`border${side}Width`]);
        if (!width) continue;
        doc.setDrawColor(...rgb(style[`border${side}Color`]).slice(0, 3));
        doc.setLineWidth(width * PT);
        const inset = cell ? 0 : width / 2;
        const [x1, y1, x2, y2] = {
          Top: [box.left, box.top + inset, box.right, box.top + inset],
          Bottom: [box.left, box.bottom - inset, box.right, box.bottom - inset],
          Left: [box.left + inset, box.top, box.left + inset, box.bottom],
          Right: [box.right - inset, box.top, box.right - inset, box.bottom],
        }[side];
        doc.line(x(x1), y(y1), x(x2), y(y2));
      }
    }

    const mark = page.querySelector("svg").getBoundingClientRect();
    doc.addImage(logo, "PNG", x(mark.left), y(mark.top), mark.width * PT, mark.height * PT, "logo");

    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!node.data.trim() || !parent.getClientRects().length) continue;
      const style = getComputedStyle(parent);
      // One run of text per line the browser broke this into.
      const lines = [];
      for (let i = 0; i < node.length; i += 1) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getClientRects()[0];
        if (!box?.width) continue;
        const line = lines.at(-1);
        if (line && Math.abs(line.top - box.top) < 2) { line.text += node.data[i]; line.right = box.right; }
        else lines.push({ text: node.data[i], left: box.left, right: box.right, top: box.top, height: box.height });
      }
      const size = parseFloat(style.fontSize);
      doc.setFont(FONT, Number(style.fontWeight) >= 600 ? "bold" : "normal");
      doc.setFontSize(size * PT);
      doc.setTextColor(...rgb(style.color).slice(0, 3));
      for (const line of lines) {
        const text = line.text.replace(/\s/g, " ");
        const baseline = line.top + line.height * ASCENT;
        doc.text(style.textTransform === "uppercase" ? text.toUpperCase() : text, x(line.left), y(baseline), { charSpace: (parseFloat(style.letterSpacing) || 0) * PT });
        if (parent.closest("u")) {
          doc.setDrawColor(...rgb(style.color).slice(0, 3));
          doc.setLineWidth(0.6);
          doc.line(x(line.left), y(baseline + 1.5), x(line.right), y(baseline + 1.5));
        }
      }
    }
  });
}

// Letters the PDF font doesn't have, such as Hindi or Telugu. The browser's own
// print can still draw those.
const DRAWABLE = /^[\s\u0020-\u007e\u00a0-\u017f\u0391-\u03a1\u03a3-\u03c9\u2010\u2012-\u2022\u2026\u2030\u2032-\u2034\u2039\u203a\u20ac\u20b9\u2122\u2126\u2153\u2154\u215b-\u215e\u2190-\u2193\u2212\u2248\u2260\u2264\u2265]*$/;
export const canDraw = (pages) => pages.every((page) => DRAWABLE.test(page.textContent));
