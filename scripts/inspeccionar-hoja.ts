import fs from "node:fs";
import * as XLSX from "xlsx";

const ruta = process.argv[2];
const nombreHoja = process.argv[3];
const buffer = fs.readFileSync(ruta);
const libro = XLSX.read(buffer, { type: "buffer" });

console.log("Hojas:", libro.SheetNames.join(", "));

if (nombreHoja) {
  const hoja = libro.Sheets[nombreHoja];
  if (!hoja) {
    console.error(`Hoja "${nombreHoja}" no existe.`);
    process.exit(1);
  }
  const filas = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, defval: "" });
  filas.forEach((fila, i) => {
    const celdas = fila
      .map((c, colIndex) => {
        if (c === "" || c == null) return null;
        const colLetra = XLSX.utils.encode_col(colIndex);
        return `[${colLetra}]${c}`;
      })
      .filter(Boolean)
      .join(" | ");
    if (celdas) console.log(`Fila ${i + 1}: ${celdas}`);
  });
}
