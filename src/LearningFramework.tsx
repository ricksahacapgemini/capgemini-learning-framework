import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import readXlsxFile from 'read-excel-file/browser'

const categories = [
  'Architect',
  'BA',
  'Industry',
  'Cloud',
  'AI',
  'Claude',
  'Ocean',
  'Agile',
  'EM',
] as const

const levels = ['Level 0', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'] as const

type Category = typeof categories[number]
type Level = typeof levels[number]
type CountLevel = Level | 'Unassigned'
type Certification = {
  id: string
  employee: string
  name: string
  category: Category
  level: Level | null
}
type ManualCounts = Partial<Record<Category, Partial<Record<CountLevel, number>>>>
type LearningData = {
  records: Certification[]
  manualCounts: ManualCounts
}
type SpreadsheetCell = string | number | boolean | Date | null
type SpreadsheetWorksheet = {
  name: string
  data: SpreadsheetCell[][]
}
type SpreadsheetColumnMap = {
  employee: string
  certification: string
  category: string
  level: string
}

const storageKey = 'linguaflow-learning-certifications'
const sharedCountsUrl = 'https://api.github.com/repos/ricksahacapgemini/capgemini-learning-framework-data/contents/counts.json?ref=main'
const sharedCountsEditorUrl = 'https://github.com/ricksahacapgemini/capgemini-learning-framework-data/edit/main/counts.json'
const emptySpreadsheetColumnMap: SpreadsheetColumnMap = {
  employee: '',
  certification: '',
  category: '',
  level: '',
}
type SharedCountsSnapshot = Record<Category, Record<Level, number>>
type SharedCountsDocument = {
  published: boolean
  updatedAt: string | null
  counts: SharedCountsSnapshot
}
type SharedCountsLoadState = 'loading' | 'unpublished' | 'available' | 'error'

function emptySharedCountsSnapshot(): SharedCountsSnapshot {
  const counts = {} as SharedCountsSnapshot
  for (const item of categories) {
    counts[item] = {
      'Level 0': 0,
      'Level 1': 0,
      'Level 2': 0,
      'Level 3': 0,
      'Level 4': 0,
      'Level 5': 0,
    }
  }
  return counts
}

function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && categories.some((category) => category === value)
}

function isLevel(value: unknown): value is Level {
  return typeof value === 'string' && levels.some((level) => level === value)
}

function getCategoryLabel(category: Category) {
  if (category === 'BA') return 'Business Analysis'
  if (category === 'EM') return 'Engagement Management'
  return category
}

function parseCertification(value: unknown): Certification | undefined {
  if (!value || typeof value !== 'object') return undefined
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string'
    || typeof record.employee !== 'string'
    || typeof record.name !== 'string'
    || !isCategory(record.category)
    || (record.level !== undefined && record.level !== null && !isLevel(record.level))) {
    return undefined
  }

  return {
    id: record.id,
    employee: record.employee,
    name: record.name,
    category: record.category,
    level: isLevel(record.level) ? record.level : null,
  }
}

function parseCertifications(value: unknown): Certification[] | undefined {
  if (!Array.isArray(value)) return undefined
  const records: Certification[] = []
  for (const item of value) {
    const record = parseCertification(item)
    if (!record) return undefined
    records.push(record)
  }
  return records
}

function parseManualCounts(value: unknown): ManualCounts | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined

  const result: ManualCounts = {}
  for (const [categoryName, valueForCategory] of Object.entries(value)) {
    if (!isCategory(categoryName)) return undefined

    if (typeof valueForCategory === 'number') {
      if (!Number.isSafeInteger(valueForCategory) || valueForCategory < 0) return undefined
      result[categoryName] = { Unassigned: valueForCategory }
      continue
    }

    if (!valueForCategory || typeof valueForCategory !== 'object' || Array.isArray(valueForCategory)) return undefined
    const levelCounts: Partial<Record<CountLevel, number>> = {}
    for (const [levelName, count] of Object.entries(valueForCategory)) {
      if ((levelName !== 'Unassigned' && !isLevel(levelName))
        || typeof count !== 'number'
        || !Number.isSafeInteger(count)
        || count < 0) {
        return undefined
      }
      levelCounts[levelName as CountLevel] = count
    }
    result[categoryName] = levelCounts
  }
  return result
}

function parseSharedCountsDocument(value: unknown): SharedCountsDocument | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const document = value as Record<string, unknown>
  if (document.version !== 1 || typeof document.published !== 'boolean') return undefined

  if (!document.published) {
    if (document.updatedAt !== null
      || !document.counts
      || typeof document.counts !== 'object'
      || Array.isArray(document.counts)) {
      return undefined
    }
    return { published: false, updatedAt: null, counts: emptySharedCountsSnapshot() }
  }

  if (typeof document.updatedAt !== 'string'
    || Number.isNaN(Date.parse(document.updatedAt))
    || !document.counts
    || typeof document.counts !== 'object'
    || Array.isArray(document.counts)) {
    return undefined
  }

  const sourceCounts = document.counts as Record<string, unknown>
  const counts = {} as SharedCountsSnapshot
  for (const item of categories) {
    const sourceLevels = sourceCounts[item]
    if (!sourceLevels || typeof sourceLevels !== 'object' || Array.isArray(sourceLevels)) return undefined

    const levelCounts: Record<Level, number> = {
      'Level 0': 0,
      'Level 1': 0,
      'Level 2': 0,
      'Level 3': 0,
      'Level 4': 0,
      'Level 5': 0,
    }
    for (const currentLevel of levels) {
      const count = (sourceLevels as Record<string, unknown>)[currentLevel]
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return undefined
      levelCounts[currentLevel] = count
    }
    counts[item] = levelCounts
  }

  return { published: true, updatedAt: document.updatedAt, counts }
}

function parseLearningData(value: unknown): LearningData | undefined {
  const legacyRecords = parseCertifications(value)
  if (legacyRecords) return { records: legacyRecords, manualCounts: {} }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const data = value as Record<string, unknown>
    const records = parseCertifications(data.records)
    const manualCounts = parseManualCounts(data.manualCounts)
    if (records && manualCounts) return { records, manualCounts }
  }
  return undefined
}

function normalizeHeader(value: unknown): string {
  return String(value ?? '').toLocaleLowerCase().replace(/[^a-z0-9]/g, '')
}

function findSpreadsheetColumn(headers: SpreadsheetCell[], aliases: string[]): string {
  const normalizedAliases = aliases.map(normalizeHeader)
  const index = headers.findIndex((header) => normalizedAliases.includes(normalizeHeader(header)))
  return index < 0 ? '' : String(index)
}

function guessSpreadsheetColumns(headers: SpreadsheetCell[]): SpreadsheetColumnMap {
  return {
    employee: findSpreadsheetColumn(headers, ['employee', 'employee name', 'person', 'person name', 'name']),
    certification: findSpreadsheetColumn(headers, ['certification', 'certification name', 'certificate', 'credential']),
    category: findSpreadsheetColumn(headers, ['category', 'learning area', 'area', 'capability']),
    level: findSpreadsheetColumn(headers, ['level', 'certification level']),
  }
}

function findSpreadsheetDataSheet(sheets: SpreadsheetWorksheet[]): SpreadsheetWorksheet {
  return sheets.find(({ data }) => {
    const columns = guessSpreadsheetColumns(data[0] ?? [])
    return columns.employee !== '' && columns.level !== ''
  }) ?? sheets[0]
}

function readCellText(value: SpreadsheetCell | undefined): string {
  if (value instanceof Date) return value.toLocaleDateString()
  return String(value ?? '').trim()
}

function parseSpreadsheetCategory(value: string): Category | undefined {
  const normalized = normalizeHeader(value)
  const aliases: Record<string, Category> = {
    architect: 'Architect',
    ba: 'BA',
    babusinessanalysis: 'BA',
    businessanalysis: 'BA',
    businessanalysisba: 'BA',
    industry: 'Industry',
    cloud: 'Cloud',
    ai: 'AI',
    claude: 'Claude',
    ocean: 'Ocean',
    agile: 'Agile',
    em: 'EM',
    emengagementmanagement: 'EM',
    engagementmanagement: 'EM',
    engagementmanagementem: 'EM',
  }
  return aliases[normalized]
}

function parseSpreadsheetLevel(value: string): Level | undefined {
  const match = value.match(/(?:level|l)?\s*([0-5])(?:\b|$)/i)
  return match ? `Level ${match[1]}` as Level : undefined
}

function buildSpreadsheetRecords(
  rows: SpreadsheetCell[][],
  columnMap: SpreadsheetColumnMap,
  defaultCategory: Category | '',
): { records: Certification[]; skipped: number; mappingComplete: boolean } {
  const employeeColumn = columnMap.employee === '' ? -1 : Number(columnMap.employee)
  const categoryColumn = columnMap.category === '' ? -1 : Number(columnMap.category)
  const levelColumn = columnMap.level === '' ? -1 : Number(columnMap.level)
  const hasCategoryColumn = Number.isInteger(categoryColumn) && categoryColumn >= 0
  const requiredColumnsAreValid = [employeeColumn, levelColumn].every((column) => Number.isInteger(column) && column >= 0)
  if (!requiredColumnsAreValid || (!hasCategoryColumn && !defaultCategory)) {
    return { records: [], skipped: 0, mappingComplete: false }
  }

  const certificationColumn = columnMap.certification === '' ? -1 : Number(columnMap.certification)
  const records: Certification[] = []
  let skipped = 0

  for (const row of rows.slice(1)) {
    if (!row.some((cell) => readCellText(cell) !== '')) continue

    const employee = readCellText(row[employeeColumn])
    const category = hasCategoryColumn
      ? parseSpreadsheetCategory(readCellText(row[categoryColumn]))
      : defaultCategory || undefined
    const level = parseSpreadsheetLevel(readCellText(row[levelColumn]))
    if (!employee || !category || !level) {
      skipped += 1
      continue
    }

    const certificationName = certificationColumn < 0
      ? 'Imported from Excel'
      : readCellText(row[certificationColumn]) || 'Imported from Excel'
    records.push({
      id: crypto.randomUUID(),
      employee,
      name: certificationName,
      category,
      level,
    })
  }

  return { records, skipped, mappingComplete: true }
}

function readLearningData(): LearningData {
  const saved = window.localStorage.getItem(storageKey)
  if (!saved) return { records: [], manualCounts: {} }

  const parsed: unknown = JSON.parse(saved)
  const data = parseLearningData(parsed)
  if (data) return data
  throw new Error('Saved certification data has an unexpected format.')
}

function LearningFramework() {
  const [initialStorage] = useState(() => {
    try {
      return { data: readLearningData(), error: '' }
    } catch (error) {
      return {
        data: { records: [], manualCounts: {} },
        error: error instanceof Error ? error.message : 'Saved certification data could not be loaded.',
      }
    }
  })
  const [data, setData] = useState<LearningData>(initialStorage.data)
  const [storageReady, setStorageReady] = useState(!initialStorage.error)
  const [employee, setEmployee] = useState('')
  const [certificationName, setCertificationName] = useState('')
  const [category, setCategory] = useState<Category>('Architect')
  const [level, setLevel] = useState<Level>('Level 0')
  const [entryMode, setEntryMode] = useState<'count' | 'record'>('count')
  const [countInput, setCountInput] = useState('')
  const [accessRequestGithubUsername, setAccessRequestGithubUsername] = useState('')
  const [accessRequestNotice, setAccessRequestNotice] = useState('')
  const [notice, setNotice] = useState('')
  const [storageError, setStorageError] = useState(initialStorage.error)
  const [selectedCategory, setSelectedCategory] = useState<Category | 'All'>('All')
  const [sharedCounts, setSharedCounts] = useState<SharedCountsSnapshot | null>(emptySharedCountsSnapshot())
  const [sharedCountsUpdatedAt, setSharedCountsUpdatedAt] = useState<string | null>(null)
  const [sharedCountsLoadState, setSharedCountsLoadState] = useState<SharedCountsLoadState>('loading')
  const [sharedCountsLoadError, setSharedCountsLoadError] = useState('')
  const [reportNotice, setReportNotice] = useState('')
  const spreadsheetFileInput = useRef<HTMLInputElement>(null)
  const [spreadsheetFileName, setSpreadsheetFileName] = useState('')
  const [spreadsheetSheets, setSpreadsheetSheets] = useState<SpreadsheetWorksheet[]>([])
  const [selectedSpreadsheetSheet, setSelectedSpreadsheetSheet] = useState('')
  const [spreadsheetColumnMap, setSpreadsheetColumnMap] = useState<SpreadsheetColumnMap>(emptySpreadsheetColumnMap)
  const [spreadsheetDefaultCategory, setSpreadsheetDefaultCategory] = useState<Category | ''>('')
  const [spreadsheetNotice, setSpreadsheetNotice] = useState('')
  const [spreadsheetNoticeIsError, setSpreadsheetNoticeIsError] = useState(false)
  const { records, manualCounts } = data

  useEffect(() => {
    if (!storageReady) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(data))
    } catch {
      setStorageError('Certification data could not be saved in this browser.')
    }
  }, [data, storageReady])

  useEffect(() => {
    let active = true

    const requestPersistentStorage = async () => {
      if (!navigator.storage?.persisted || !navigator.storage.persist) return

      const alreadyPersistent = await navigator.storage.persisted()
      if (!alreadyPersistent) await navigator.storage.persist()
    }

    void requestPersistentStorage().catch((error: unknown) => {
      if (active) {
        setStorageError(error instanceof Error
          ? `Browser storage protection could not be enabled: ${error.message}`
          : 'Browser storage protection could not be enabled.')
      }
    })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    let requestInProgress = false
    let hasLoadedDocument = false

    const refreshSharedCounts = async () => {
      if (requestInProgress) return
      requestInProgress = true
      try {
        const response = await fetch(sharedCountsUrl, {
          cache: 'no-store',
          headers: { Accept: 'application/vnd.github.raw+json' },
        })
        if (!response.ok) throw new Error(`Shared counts could not be loaded (HTTP ${response.status}).`)
        const document = parseSharedCountsDocument(await response.json())
        if (!document) throw new Error('The shared counts file has an invalid format.')
        if (!active) return

        hasLoadedDocument = true
        setSharedCounts(document.counts)
        setSharedCountsUpdatedAt(document.updatedAt)
        setSharedCountsLoadError('')
        setSharedCountsLoadState(document.published ? 'available' : 'unpublished')
      } catch (error) {
        if (!active) return
        if (!hasLoadedDocument) setSharedCounts(null)
        setSharedCountsLoadState('error')
        setSharedCountsLoadError(error instanceof Error
          ? error.message
          : 'Shared counts could not be loaded.')
      } finally {
        requestInProgress = false
      }
    }

    const handleFocus = () => { void refreshSharedCounts() }
    void refreshSharedCounts()
    const intervalId = window.setInterval(() => { void refreshSharedCounts() }, 60_000)
    window.addEventListener('focus', handleFocus)
    return () => {
      active = false
      window.clearInterval(intervalId)
      window.removeEventListener('focus', handleFocus)
    }
  }, [])

  const counts = useMemo(() => categories.map((item) => {
    const unassigned = sharedCounts
      ? 0
      : (manualCounts[item]?.Unassigned ?? 0)
        + records.filter((record) => record.category === item && record.level === null).length
    const levelCounts = levels.map((currentLevel) => {
      const recordCount = records.filter((record) => record.category === item && record.level === currentLevel).length
      return {
        level: currentLevel,
        count: sharedCounts
          ? sharedCounts[item][currentLevel]
          : manualCounts[item]?.[currentLevel] ?? recordCount,
      }
    })
    return {
      category: item,
      unassigned,
      levelCounts,
      count: levelCounts.reduce((total, entry) => total + entry.count, 0),
    }
  }), [manualCounts, records, sharedCounts])
  const totalCount = counts.reduce((total, item) => total + item.count, 0)
  const sharedCountsStatus = sharedCountsLoadState === 'loading'
    ? 'Loading public shared counts from GitHub…'
    : sharedCountsLoadState === 'unpublished'
      ? 'Approved shared counts have not been published; showing shared zero placeholders.'
      : sharedCountsLoadState === 'available'
      ? `Shared counts are public to anyone on the internet${sharedCountsUpdatedAt ? ` · updated ${new Date(sharedCountsUpdatedAt).toLocaleString()}` : ''}.`
        : sharedCounts
          ? `Could not refresh shared counts; showing the last published values${sharedCountsUpdatedAt ? ` from ${new Date(sharedCountsUpdatedAt).toLocaleString()}` : ''}.`
          : `Shared counts are unavailable; showing this browser’s local data. ${sharedCountsLoadError}`

  const generateReport = async () => {
    if (!sharedCounts || sharedCountsLoadState === 'loading' || sharedCountsLoadState === 'unpublished') {
      setReportNotice('Shared counts are not ready yet. Try again once they have loaded.')
      return
    }

    setReportNotice('Generating Word report…')
    try {
      const {
        Document,
        HeadingLevel,
        PageOrientation,
        Packer,
        Paragraph,
        Table,
        TableCell,
        TableRow,
        TextRun,
        WidthType,
      } = await import('docx')
      const generatedAt = new Date()
      const levelTotals = levels.map((currentLevel) => (
        counts.reduce((sum, item) => (
          sum + (item.levelCounts.find((entry) => entry.level === currentLevel)?.count ?? 0)
        ), 0)
      ))
      const makeCell = (text: string, bold = false) => new TableCell({
        children: [new Paragraph({ children: [new TextRun({ text, bold })] })],
      })
      const tableRows = [
        new TableRow({
          tableHeader: true,
          children: ['Learning area', ...levels, 'Total'].map((label) => makeCell(label, true)),
        }),
        ...counts.map(({ category: item, count, levelCounts }) => new TableRow({
          children: [
            makeCell(getCategoryLabel(item)),
            ...levelCounts.map(({ count: levelCount }) => makeCell(levelCount.toLocaleString())),
            makeCell(count.toLocaleString(), true),
          ],
        })),
        new TableRow({
          children: [
            makeCell('Overall total', true),
            ...levelTotals.map((count) => makeCell(count.toLocaleString(), true)),
            makeCell(totalCount.toLocaleString(), true),
          ],
        }),
      ]
      const document = new Document({
        sections: [{
          properties: {
            page: {
              size: { orientation: PageOrientation.LANDSCAPE },
            },
          },
          children: [
            new Paragraph({ text: 'Capgemini Learning Framework', heading: HeadingLevel.TITLE }),
            new Paragraph({ text: 'Certification Count Summary', heading: HeadingLevel.HEADING_1 }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Report generated: ', bold: true }),
                new TextRun(generatedAt.toLocaleString()),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Counts last updated: ', bold: true }),
                new TextRun(sharedCountsUpdatedAt ? new Date(sharedCountsUpdatedAt).toLocaleString() : 'Not available'),
              ],
            }),
            new Paragraph({ text: 'Summary', heading: HeadingLevel.HEADING_2 }),
            new Paragraph(`The dashboard currently shows ${totalCount.toLocaleString()} certifications across ${counts.length} learning areas.`),
            new Paragraph({
              children: [
                new TextRun({ text: 'Counts by level: ', bold: true }),
                new TextRun(levels.map((currentLevel, index) => (
                  `${currentLevel}: ${(levelTotals[index] ?? 0).toLocaleString()}`
                )).join(' · ')),
              ],
            }),
            new Paragraph({ text: 'Detailed counts by learning area', heading: HeadingLevel.HEADING_2 }),
            new Table({
              rows: tableRows,
              width: { size: 100, type: WidthType.PERCENTAGE },
            }),
            new Paragraph({
              children: [
                new TextRun({
                  text: 'This report contains aggregate counts only. Individual records and personal data are excluded.',
                  italics: true,
                }),
              ],
            }),
          ],
        }],
      })
      const blob = await Packer.toBlob(document)
      const downloadUrl = URL.createObjectURL(blob)
      const downloadLink = window.document.createElement('a')
      downloadLink.href = downloadUrl
      downloadLink.download = `Learning-Framework-Report-${generatedAt.toISOString().slice(0, 10)}.docx`
      downloadLink.click()
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
      setReportNotice('Word report generated and downloaded.')
    } catch (error) {
      setReportNotice(error instanceof Error
        ? `Report could not be generated: ${error.message}`
        : 'Report could not be generated.')
    }
  }

  const loadSpreadsheet = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return

    setSpreadsheetSheets([])
    setSelectedSpreadsheetSheet('')
    setSpreadsheetNotice('')
    setSpreadsheetNoticeIsError(false)
    try {
      const sheets = await readXlsxFile(file)
      const importedSheets = sheets
        .filter(({ data: sheetData }) => sheetData.length > 0)
        .map(({ sheet, data: sheetData }) => ({
          name: sheet,
          data: sheetData,
        }))
      if (importedSheets.length === 0) throw new Error('The workbook has no non-empty worksheets.')

      const firstSheet = findSpreadsheetDataSheet(importedSheets)
      setSpreadsheetFileName(file.name)
      setSpreadsheetSheets(importedSheets)
      setSelectedSpreadsheetSheet(firstSheet.name)
      setSpreadsheetColumnMap(guessSpreadsheetColumns(firstSheet.data[0] ?? []))
      setSpreadsheetDefaultCategory('')
      setSpreadsheetNotice('')
      setSpreadsheetNoticeIsError(false)
    } catch (error) {
      setSpreadsheetNotice(error instanceof Error
        ? `Excel file could not be read: ${error.message}`
        : 'Excel file could not be read.')
      setSpreadsheetNoticeIsError(true)
    } finally {
      input.value = ''
    }
  }

  const selectedSheet = spreadsheetSheets.find((sheet) => sheet.name === selectedSpreadsheetSheet)
  const spreadsheetHeaders = selectedSheet?.data[0] ?? []
  const spreadsheetColumnNames = spreadsheetHeaders.map((header, index) => (
    readCellText(header) || `Column ${index + 1}`
  ))
  const spreadsheetPreview = useMemo(() => (
    selectedSheet
      ? buildSpreadsheetRecords(selectedSheet.data, spreadsheetColumnMap, spreadsheetDefaultCategory)
      : { records: [], skipped: 0, mappingComplete: false }
  ), [selectedSheet, spreadsheetColumnMap, spreadsheetDefaultCategory])

  const selectSpreadsheetSheet = (sheetName: string) => {
    const sheet = spreadsheetSheets.find((item) => item.name === sheetName)
    if (!sheet) return
    setSelectedSpreadsheetSheet(sheetName)
    setSpreadsheetColumnMap(guessSpreadsheetColumns(sheet.data[0] ?? []))
    setSpreadsheetDefaultCategory('')
    setSpreadsheetNotice('')
    setSpreadsheetNoticeIsError(false)
  }

  const importSpreadsheetRecords = () => {
    const existingKeys = new Set(records.map((record) => (
      `${record.category}|${record.level}|${record.employee.toLocaleLowerCase()}|${record.name.toLocaleLowerCase()}`
    )))
    const importedRecords = spreadsheetPreview.records.filter((record) => {
      const key = `${record.category}|${record.level}|${record.employee.toLocaleLowerCase()}|${record.name.toLocaleLowerCase()}`
      if (existingKeys.has(key)) return false
      existingKeys.add(key)
      return true
    })

    if (importedRecords.length === 0) {
      setSpreadsheetNotice(`No new records imported; ${spreadsheetPreview.records.length} duplicate records were skipped.`)
      setSpreadsheetNoticeIsError(false)
      return
    }

    if (!window.confirm(`Add ${importedRecords.length} records from ${spreadsheetFileName}? Existing records will be kept.`)) return

    setData((current) => ({ ...current, records: [...importedRecords, ...current.records] }))
    setSelectedCategory('All')
    setSpreadsheetDefaultCategory('')
    const duplicateCount = spreadsheetPreview.records.length - importedRecords.length
    const skippedMessages = [
      spreadsheetPreview.skipped > 0 ? `${spreadsheetPreview.skipped} invalid rows skipped` : '',
      duplicateCount > 0 ? `${duplicateCount} duplicate records skipped` : '',
    ].filter(Boolean)
    setSpreadsheetNotice(`${importedRecords.length} records imported${skippedMessages.length > 0 ? `; ${skippedMessages.join('; ')}` : ''}.`)
    setSpreadsheetNoticeIsError(false)
    setSpreadsheetSheets([])
    setSelectedSpreadsheetSheet('')
    setSpreadsheetFileName('')
    setSpreadsheetColumnMap(emptySpreadsheetColumnMap)
  }

  const closeSpreadsheetImport = () => {
    setSpreadsheetSheets([])
    setSelectedSpreadsheetSheet('')
    setSpreadsheetFileName('')
    setSpreadsheetColumnMap(emptySpreadsheetColumnMap)
    setSpreadsheetDefaultCategory('')
    setSpreadsheetNotice('')
    setSpreadsheetNoticeIsError(false)
  }

  const visibleRecords = useMemo(() => records.filter((record) => (
    selectedCategory === 'All' || record.category === selectedCategory
  )), [records, selectedCategory])

  const setLevelCount = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const latestCount = Number(countInput)
    if (!countInput.trim() || !Number.isSafeInteger(latestCount) || latestCount < 0) {
      setNotice('Enter a whole number greater than or equal to zero.')
      return
    }

    setData((current) => ({
      ...current,
      manualCounts: {
        ...current.manualCounts,
        [category]: {
          ...current.manualCounts[category],
          [level]: latestCount,
        },
      },
    }))
    setCountInput('')
    setNotice(`${category}, ${level} count updated to ${latestCount.toLocaleString()}.`)
  }

  const requestEditAccess = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const username = accessRequestGithubUsername.trim()
    if (username.length > 39 || !/^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/.test(username)) {
      setAccessRequestNotice('Enter a valid GitHub username using letters, numbers, and single hyphens.')
      return
    }

    const subject = 'Request access to edit shared certification counts'
    const body = [
      'Hello Rick,',
      '',
      'Please grant me write access to the Capgemini Learning Framework shared counts repository.',
      `GitHub username: ${username}`,
      '',
      'I will update approved aggregate certification counts only.',
      '',
      'Thank you.',
    ].join('\n')
    window.location.href = `mailto:rick.saha@capgemini.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    setAccessRequestNotice('Review the email draft and press Send. Access is granted only after Rick approves it.')
  }

  const addCertification = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const employeeName = employee.trim()
    const credentialName = certificationName.trim()
    if (!employeeName || !credentialName) {
      setNotice('Enter both a person and certification name.')
      return
    }

    const duplicate = records.some((record) => (
      record.category === category
      && record.level === level
      && record.employee.toLocaleLowerCase() === employeeName.toLocaleLowerCase()
      && record.name.toLocaleLowerCase() === credentialName.toLocaleLowerCase()
    ))
    if (duplicate) {
      setNotice('That certification is already recorded for this person, category, and level.')
      return
    }

    setData((current) => ({
      ...current,
      records: [{
        id: crypto.randomUUID(),
        employee: employeeName,
        name: credentialName,
        category,
        level,
      }, ...current.records],
    }))
    setEmployee('')
    setCertificationName('')
    setNotice('Certification added.')
  }

  const removeCertification = (id: string) => {
    setData((current) => ({
      ...current,
      records: current.records.filter((record) => record.id !== id),
    }))
    setNotice('Certification removed.')
  }

  return (
    <>
      <section className="learning-hero">
        <div>
          <p className="eyebrow">Capability development</p>
          <h1>Learning framework</h1>
          <p className="hero-description">Track certification counts by learning area and by Level 0 through Level 5 across Architect, Business Analysis, Industry, Cloud, AI, Claude, Ocean, Agile, and Engagement Management.</p>
        </div>
        <div className="learning-hero-aside">
          <button
            className="generate-report-button"
            type="button"
            onClick={() => { void generateReport() }}
            disabled={!sharedCounts || sharedCountsLoadState === 'loading' || sharedCountsLoadState === 'unpublished'}
          >
            Generate Report
          </button>
          <span className="report-notice" role="status" aria-live="polite">{reportNotice}</span>
          <div className="learning-total" aria-live="polite">
            <span className="learning-total-number">{totalCount.toLocaleString()}</span>
            <span className="learning-total-label">Level 0–5 total</span>
          </div>
        </div>
      </section>

      <section className="learning-content" aria-label="Certification dashboard">
        <div className="learning-section-heading">
          <div>
            <p className="eyebrow">Overview</p>
            <h2>Certification counts by level</h2>
          </div>
          <div className="storage-tools">
            <span className="shared-count-status" role="status">{sharedCountsStatus}</span>
            <a className="storage-tool-link shared-count-edit-link" href={sharedCountsEditorUrl} target="_blank" rel="noreferrer">
              Edit shared counts in GitHub
            </a>
          </div>
        </div>

        <div className="category-grid">
          {counts.map(({ category: item, count, levelCounts, unassigned }) => (
            <button
              className={`category-card ${selectedCategory === item ? 'selected' : ''}`}
              key={item}
              onClick={() => setSelectedCategory(selectedCategory === item ? 'All' : item)}
              aria-pressed={selectedCategory === item}
            >
              <span className="category-card-top">
                <span>{getCategoryLabel(item)}</span>
                <span className="category-arrow">↗</span>
              </span>
              <span className="category-total"><strong>{count.toLocaleString()}</strong><span>Level 0–5 total</span></span>
              <span className="level-count-grid">
                {levelCounts.map(({ level: currentLevel, count: levelCount }) => (
                  <span className="level-count-cell" key={currentLevel}>
                    <span>{currentLevel}</span>
                    <strong>{levelCount.toLocaleString()}</strong>
                  </span>
                ))}
              </span>
              {unassigned > 0 && <span className="category-unassigned">{unassigned.toLocaleString()} unassigned</span>}
            </button>
          ))}
        </div>

        <div className="learning-columns">
          <section className="record-panel" aria-labelledby="entry-panel-title">
            <p className="eyebrow">Add to your framework</p>
            <h2 id="entry-panel-title">
              {entryMode === 'count'
                ? sharedCounts ? 'Update shared counts' : 'Add certificate count'
                : 'Record a certification'}
            </h2>
            <div className="entry-mode-buttons" role="group" aria-label="Entry type">
              <button type="button" className={entryMode === 'count' ? 'active' : ''} onClick={() => { setEntryMode('count'); setNotice('') }} aria-pressed={entryMode === 'count'}>Count only</button>
              <button type="button" className={entryMode === 'record' ? 'active' : ''} onClick={() => { setEntryMode('record'); setNotice('') }} aria-pressed={entryMode === 'record'}>Add person &amp; certificate</button>
            </div>
            {entryMode === 'count' ? (
              sharedCounts ? (
                <div className="certification-form">
                  <p className="count-entry-description">The dashboard now uses the shared public counts file. Authorized GitHub editors can update it; changes appear for everyone after the file is committed.</p>
                  <a className="add-certification-button shared-count-edit-button" href={sharedCountsEditorUrl} target="_blank" rel="noreferrer">
                    Edit shared counts in GitHub <span>↗</span>
                  </a>
                  <form className="certification-form access-request-form" onSubmit={requestEditAccess}>
                    <p className="count-entry-description">Need edit access? Enter your GitHub username to open a prefilled email request. Review it and press Send; access is granted manually after approval.</p>
                    <label htmlFor="access-request-github-username">GitHub username</label>
                    <input
                      id="access-request-github-username"
                      value={accessRequestGithubUsername}
                      onChange={(event) => {
                        setAccessRequestGithubUsername(event.target.value)
                        setAccessRequestNotice('')
                      }}
                      placeholder="e.g. octocat"
                      maxLength={39}
                      pattern="[A-Za-z0-9]+(-[A-Za-z0-9]+)*"
                      title="Use letters, numbers, and single hyphens only."
                      autoComplete="username"
                      required
                    />
                    <button className="add-certification-button" type="submit">Request edit access <span>✉</span></button>
                    {accessRequestNotice && <p className="form-notice" role="status">{accessRequestNotice}</p>}
                  </form>
                </div>
              ) : (
                <form className="certification-form" onSubmit={setLevelCount}>
                  <p className="count-entry-description">Set a count stored only in this browser. Once shared counts are published, update them using the public GitHub counts file.</p>
                  <label htmlFor="count-category">Learning area</label>
                  <select id="count-category" value={category} onChange={(event) => {
                    if (isCategory(event.target.value)) setCategory(event.target.value)
                  }}>
                    {categories.map((item) => <option key={item} value={item}>{item === 'BA' ? 'BA — Business Analysis' : item === 'EM' ? 'EM — Engagement Management' : item}</option>)}
                  </select>
                  <label htmlFor="count-level">Certification level</label>
                  <select id="count-level" value={level} onChange={(event) => {
                    if (isLevel(event.target.value)) setLevel(event.target.value)
                  }}>
                    {levels.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                  <label htmlFor="count-to-add">Latest certificate count</label>
                  <input id="count-to-add" type="number" min="0" step="1" inputMode="numeric" value={countInput} onChange={(event) => setCountInput(event.target.value)} placeholder="e.g. 24" required />
                  <button className="add-certification-button" type="submit">Save latest count <span>✓</span></button>
                  {notice && <p className="form-notice" role="status">{notice}</p>}
                </form>
              )
            ) : (
              <form className="certification-form" onSubmit={addCertification}>
                <p className="count-entry-description">Individual records are stored only in this browser and do not change the shared aggregate counts.</p>
                <label htmlFor="employee-name">Person</label>
                <input id="employee-name" value={employee} onChange={(event) => setEmployee(event.target.value)} placeholder="e.g. Alex Morgan" maxLength={100} required />
                <label htmlFor="certification-name">Certification</label>
                <input id="certification-name" value={certificationName} onChange={(event) => setCertificationName(event.target.value)} placeholder="e.g. AWS Solutions Architect" maxLength={120} required />
                <label htmlFor="record-category">Learning area</label>
                <select id="record-category" value={category} onChange={(event) => {
                  if (isCategory(event.target.value)) setCategory(event.target.value)
                }}>
                  {categories.map((item) => <option key={item} value={item}>{item === 'BA' ? 'BA — Business Analysis' : item === 'EM' ? 'EM — Engagement Management' : item}</option>)}
                </select>
                <label htmlFor="record-level">Certification level</label>
                <select id="record-level" value={level} onChange={(event) => {
                  if (isLevel(event.target.value)) setLevel(event.target.value)
                }}>
                  {levels.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                <button className="add-certification-button" type="submit">Add certification <span>+</span></button>
                {notice && <p className="form-notice" role="status">{notice}</p>}
              </form>
            )}
            {storageError && <p className="storage-error" role="alert">{storageError} Changes may not persist after you leave this page.</p>}
          </section>

          <section className="record-panel records-panel" aria-labelledby="records-title">
            <div className="records-heading">
              <div>
                <p className="eyebrow">Individual records</p>
                <h2 id="records-title">{selectedCategory === 'All' ? 'Recent records' : `${selectedCategory} records`}</h2>
              </div>
              <div className="records-actions">
                <button className="show-all-button" type="button" onClick={() => spreadsheetFileInput.current?.click()}>Import Excel</button>
                <input
                  ref={spreadsheetFileInput}
                  className="hidden-file-input"
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  aria-label="Select an Excel workbook"
                  onChange={loadSpreadsheet}
                />
                {selectedCategory !== 'All' && <button className="show-all-button" type="button" onClick={() => setSelectedCategory('All')}>Show all</button>}
              </div>
            </div>
            {spreadsheetNotice && <p className={`spreadsheet-status ${spreadsheetNoticeIsError ? 'spreadsheet-status-error' : ''}`} role={spreadsheetNoticeIsError ? 'alert' : 'status'}>{spreadsheetNotice}</p>}
            {selectedSheet && (
              <div className="spreadsheet-import-panel">
                <p className="spreadsheet-import-title">Import from {spreadsheetFileName}</p>
                <p className="spreadsheet-import-description">The first row of the worksheet is used as column headers. Choose the employee and level columns. Map a learning-area column, or choose one default area for all rows if the worksheet has none. Certification is optional. Manual counts remain authoritative for matching level totals. Imported records are saved in this browser only.</p>
                {spreadsheetSheets.length > 1 && (
                  <label>
                    Worksheet
                    <select value={selectedSpreadsheetSheet} onChange={(event) => selectSpreadsheetSheet(event.target.value)}>
                      {spreadsheetSheets.map((sheet) => <option key={sheet.name} value={sheet.name}>{sheet.name}</option>)}
                    </select>
                  </label>
                )}
                <div className="spreadsheet-column-grid">
                  {([
                    ['employee', 'Employee name', true],
                    ['certification', 'Certification name', false],
                    ['category', 'Learning area', false],
                    ['level', 'Certification level', true],
                  ] as const).map(([field, label, required]) => (
                    <label key={field}>
                      {label}{required ? ' *' : ''}
                      <select
                        value={spreadsheetColumnMap[field]}
                        onChange={(event) => setSpreadsheetColumnMap((current) => ({ ...current, [field]: event.target.value }))}
                      >
                        <option value="">
                          {required ? 'Select a column' : field === 'category' ? 'Use a default below' : 'Not included'}
                        </option>
                        {spreadsheetColumnNames.map((name, index) => <option key={`${index}-${name}`} value={String(index)}>{name}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
                {spreadsheetColumnMap.category === '' && (
                  <label>
                    Default learning area for all rows *
                    <select value={spreadsheetDefaultCategory} onChange={(event) => {
                      const value = event.target.value
                      if (value === '') setSpreadsheetDefaultCategory('')
                      else if (isCategory(value)) setSpreadsheetDefaultCategory(value)
                    }}>
                      <option value="">Select a learning area</option>
                      {categories.map((item) => <option key={item} value={item}>{item === 'BA' ? 'BA — Business Analysis' : item === 'EM' ? 'EM — Engagement Management' : item}</option>)}
                    </select>
                  </label>
                )}
                <p className="spreadsheet-preview" role="status">
                  {spreadsheetPreview.mappingComplete
                    ? spreadsheetPreview.records.length > 0
                      ? `${spreadsheetPreview.records.length} valid rows ready${spreadsheetPreview.skipped > 0 ? `; ${spreadsheetPreview.skipped} rows will be skipped` : ''}.`
                      : 'No valid rows found. Check that the selected columns contain employee names and levels from 0 to 5.'
                    : 'Select the employee and certification-level columns, then map a learning-area column or choose a default area.'}
                </p>
                <div className="spreadsheet-import-actions">
                  <button
                    className="show-all-button"
                    type="button"
                    onClick={importSpreadsheetRecords}
                    disabled={!spreadsheetPreview.mappingComplete || spreadsheetPreview.records.length === 0}
                  >
                    Add valid records
                  </button>
                  <button className="show-all-button" type="button" onClick={closeSpreadsheetImport}>Cancel</button>
                </div>
              </div>
            )}
            {visibleRecords.length === 0 ? (
              <div className="empty-records">
                <span className="empty-records-mark">+</span>
                <p>{selectedCategory === 'All' ? 'No individual records yet.' : `No ${selectedCategory} records yet.`}</p>
                <span>Count-only entries are included in totals.</span>
              </div>
            ) : (
              <ul className="certification-list">
                {visibleRecords.map((record) => (
                  <li className="certification-row" key={record.id}>
                    <span className="record-category-tag">{record.category}</span>
                    <span className="record-description"><strong>{record.name}</strong><span>{record.employee}</span></span>
                    <span className="record-level-tag">{record.level ?? 'Unassigned'}</span>
                    <button className="remove-record-button" onClick={() => removeCertification(record.id)} aria-label={`Remove ${record.name} for ${record.employee}`} title="Remove record">×</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </section>
    </>
  )
}

export default LearningFramework
