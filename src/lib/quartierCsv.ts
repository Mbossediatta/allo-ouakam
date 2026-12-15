export interface QuartierCsvRow {
  line: number
  name: string
  chiefName: string
  latitude: string
  longitude: string
}

interface CsvRecord {
  line: number
  cells: string[]
}

const normalizeHeader = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

function detectDelimiter(text: string) {
  let commas = 0
  let semicolons = 0
  let quoted = false

  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (character === '"') {
      if (quoted && text[index + 1] === '"') index++
      else quoted = !quoted
    } else if (!quoted && character === '\n') {
      break
    } else if (!quoted && character === ',') {
      commas++
    } else if (!quoted && character === ';') {
      semicolons++
    }
  }

  return semicolons > commas ? ';' : ','
}

function parseRecords(content: string): CsvRecord[] {
  const text = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const delimiter = detectDelimiter(text)
  const records: CsvRecord[] = []
  let cells: string[] = []
  let value = ''
  let quoted = false
  let line = 1
  let recordLine = 1

  const finishRecord = () => {
    cells.push(value)
    if (cells.some((cell) => cell.trim())) records.push({ line: recordLine, cells })
    cells = []
    value = ''
    recordLine = line + 1
  }

  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        value += '"'
        index++
      } else {
        quoted = !quoted
      }
    } else if (!quoted && character === delimiter) {
      cells.push(value)
      value = ''
    } else if (character === '\n') {
      if (quoted) {
        value += '\n'
        line++
      } else {
        finishRecord()
        line++
        recordLine = line
      }
    } else {
      value += character
    }
  }

  if (quoted) throw new Error('Le fichier CSV contient un champ entre guillemets qui n’est pas fermé.')
  if (value || cells.length) finishRecord()
  return records
}

export function parseQuartierCsv(content: string): QuartierCsvRow[] {
  const records = parseRecords(content)
  const headerRecord = records[0]
  if (!headerRecord) throw new Error('Le fichier CSV est vide.')

  const headers = headerRecord.cells.map(normalizeHeader)
  const findColumn = (aliases: string[]) => headers.findIndex((header) => aliases.includes(header))
  const nameColumn = findColumn(['quartier', 'nom', 'nomquartier', 'nomduquartier'])
  const chiefColumn = findColumn(['chef', 'chefdequartier', 'nomchef', 'nomduchef', 'responsable'])
  const latitudeColumn = findColumn(['latitude', 'lat'])
  const longitudeColumn = findColumn(['longitude', 'long', 'lon', 'lng'])

  if (nameColumn < 0 || chiefColumn < 0) {
    throw new Error('Les colonnes obligatoires « quartier » et « chef » sont absentes.')
  }

  const getCell = (record: CsvRecord, column: number) => (column < 0 ? '' : (record.cells[column] ?? '').trim())
  const rows = records.slice(1).map((record) => ({
    line: record.line,
    name: getCell(record, nameColumn),
    chiefName: getCell(record, chiefColumn),
    latitude: getCell(record, latitudeColumn),
    longitude: getCell(record, longitudeColumn),
  }))

  if (rows.length === 0) throw new Error('Le fichier ne contient aucune ligne de quartier.')
  return rows
}
