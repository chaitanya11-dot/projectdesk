import re

with open('server.ts', 'r', encoding='utf-8') as f:
    content = f.read()

# ── 1. POST /api/admin/students ──────────────────────────────────────────────
# Remove: name, registrationNumber, branch, year, classroom, pin vars
# Remove: name validation block, pin validation block
old1 = (
    "    const specialId = cleanString(req.body?.specialId, 40).toUpperCase().replace(/\\s+/g, '-');\n"
    "    const name = cleanString(req.body?.name, 100);\n"
    "    const registrationNumber = cleanString(req.body?.registrationNumber, 50);\n"
    "    const receiptNumber = cleanString(req.body?.receiptNumber, 60).toUpperCase();\n"
    "    const branch = cleanString(req.body?.branch, 60);\n"
    "    const year = cleanString(req.body?.year, 24);\n"
    "    const classroom = cleanString(req.body?.classroom ?? req.body?.section, 50);\n"
    "    const batchId = cleanString(req.body?.batchId, 20) || 'batch_1';\n"
    "    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';\n"
    "\n"
    "    if (!specialId || !/^[A-Z0-9_-]{3,40}$/.test(specialId)) {\n"
    "      res.status(400).json({ error: 'Participant ID must be 3\u201340 letters, numbers, hyphens, or underscores.' });\n"
    "      return;\n"
    "    }\n"
    "    if (!name || name.length < 2) {\n"
    "      res.status(400).json({ error: 'Participant name is required (min 2 characters).' });\n"
    "      return;\n"
    "    }\n"
    "    if (pin && (pin.length < 4 || pin.length > 24)) {\n"
    "      res.status(400).json({ error: 'Optional Access PIN must be 4\u201324 characters.' });\n"
    "      return;\n"
    "    }"
)
new1 = (
    "    const specialId = cleanString(req.body?.specialId, 40).toUpperCase().replace(/\\s+/g, '-');\n"
    "    const receiptNumber = cleanString(req.body?.receiptNumber, 60).toUpperCase();\n"
    "    const batchId = cleanString(req.body?.batchId, 20) || 'batch_1';\n"
    "\n"
    "    if (!specialId || !/^[A-Z0-9_-]{3,40}$/.test(specialId)) {\n"
    "      res.status(400).json({ error: 'Participant ID must be 3\u201340 letters, numbers, hyphens, or underscores.' });\n"
    "      return;\n"
    "    }"
)
print('old1 found:', old1 in content)
content = content.replace(old1, new1)

# ── 2. POST handler participant object ───────────────────────────────────────
old2 = (
    "    const participant: StoredParticipant = {\n"
    "      id: makeId('stu'),\n"
    "      specialId,\n"
    "      name,\n"
    "      registrationNumber,\n"
    "      receiptNumber,\n"
    "      branch,\n"
    "      year,\n"
    "      classroom,\n"
    "      section: classroom || branch,\n"
    "      batchId,\n"
    "      active: true,\n"
    "      pinHash: pin ? hashPassword(pin) : null,\n"
    "      createdAt: nowIso,\n"
    "      updatedAt: nowIso,\n"
    "    };\n"
    "    await database.insertParticipant(participant);"
)
new2 = (
    "    const participant: StoredParticipant = {\n"
    "      id: makeId('stu'),\n"
    "      specialId,\n"
    "      name: '',\n"
    "      registrationNumber: '',\n"
    "      receiptNumber,\n"
    "      branch: '',\n"
    "      year: '',\n"
    "      classroom: '',\n"
    "      section: '',\n"
    "      batchId,\n"
    "      active: true,\n"
    "      pinHash: null,\n"
    "      createdAt: nowIso,\n"
    "      updatedAt: nowIso,\n"
    "    };\n"
    "    await database.insertParticipant(participant);"
)
print('old2 found:', old2 in content)
content = content.replace(old2, new2)

# ── 3. PUT handler - remove unused field updates ─────────────────────────────
old3 = (
    "    if (req.body?.name !== undefined) {\n"
    "      const name = cleanString(req.body.name, 100);\n"
    "      if (!name || name.length < 2) {\n"
    "        res.status(400).json({ error: 'Participant name cannot be empty.' });\n"
    "        return;\n"
    "      }\n"
    "      student.name = name;\n"
    "    }\n"
    "    if (req.body?.registrationNumber !== undefined) {\n"
    "      student.registrationNumber = cleanString(req.body.registrationNumber, 50);\n"
    "    }\n"
    "    if (req.body?.receiptNumber !== undefined) {\n"
    "      student.receiptNumber = cleanString(req.body.receiptNumber, 60).toUpperCase();\n"
    "    }\n"
    "    if (req.body?.branch !== undefined) {\n"
    "      student.branch = cleanString(req.body.branch, 60);\n"
    "    }\n"
    "    if (req.body?.year !== undefined) {\n"
    "      student.year = cleanString(req.body.year, 24);\n"
    "    }\n"
    "    if (req.body?.classroom !== undefined || req.body?.section !== undefined) {\n"
    "      student.classroom = cleanString(req.body.classroom ?? req.body.section, 50);\n"
    "    }\n"
    "    student.section = student.classroom || student.branch;\n"
    "    if (req.body?.batchId !== undefined) {\n"
    "      student.batchId = cleanString(req.body.batchId, 20) || 'batch_1';\n"
    "    }\n"
    "\n"
    "    if (req.body?.active !== undefined) {\n"
    "      student.active = Boolean(req.body.active);\n"
    "      if (!student.active) {\n"
    "        await database.releaseStudentSessionLocks(student.id);\n"
    "      }\n"
    "    }\n"
    "    if (req.body?.clearPin === true) {\n"
    "      student.pinHash = null;\n"
    "    } else if (typeof req.body?.pin === 'string' && req.body.pin.trim().length > 0) {\n"
    "      const pin = req.body.pin.trim();\n"
    "      if (pin.length < 4 || pin.length > 24) {\n"
    "        res.status(400).json({ error: 'Optional Access PIN must be 4\u201324 characters.' });\n"
    "        return;\n"
    "      }\n"
    "      student.pinHash = hashPassword(pin);\n"
    "    }"
)
new3 = (
    "    if (req.body?.receiptNumber !== undefined) {\n"
    "      student.receiptNumber = cleanString(req.body.receiptNumber, 60).toUpperCase();\n"
    "    }\n"
    "    if (req.body?.batchId !== undefined) {\n"
    "      student.batchId = cleanString(req.body.batchId, 20) || 'batch_1';\n"
    "    }\n"
    "    if (req.body?.active !== undefined) {\n"
    "      student.active = Boolean(req.body.active);\n"
    "      if (!student.active) {\n"
    "        await database.releaseStudentSessionLocks(student.id);\n"
    "      }\n"
    "    }"
)
print('old3 found:', old3 in content)
content = content.replace(old3, new3)

# ── 4. Import preview - remove pin spread ────────────────────────────────────
old4 = (
    "        validPreview: validation.validRows.slice(0, 100).map(({ pin, ...rest }) => ({\n"
    "          ...rest,\n"
    "          hasPin: Boolean(pin),\n"
    "        })),"
)
new4 = "        validPreview: validation.validRows.slice(0, 100),"
print('old4 found:', old4 in content)
content = content.replace(old4, new4)

# ── 5. Import commit participant object ──────────────────────────────────────
old5 = (
    "          const participant: StoredParticipant = {\n"
    "            id: makeId('stu'),\n"
    "            specialId: row.specialId,\n"
    "            name: row.name,\n"
    "            registrationNumber: row.registrationNumber,\n"
    "            receiptNumber: row.receiptNumber,\n"
    "            branch: row.branch,\n"
    "            year: row.year,\n"
    "            classroom: row.classroom,\n"
    "            section: row.classroom || row.branch,\n"
    "            batchId: row.batchId || 'batch_1',\n"
    "            active: true,\n"
    "            pinHash: row.pin ? hashPassword(row.pin) : null,\n"
    "            createdAt: nowIso,\n"
    "            updatedAt: nowIso,\n"
    "          };"
)
new5 = (
    "          const participant: StoredParticipant = {\n"
    "            id: makeId('stu'),\n"
    "            specialId: row.specialId,\n"
    "            name: '',\n"
    "            registrationNumber: '',\n"
    "            receiptNumber: row.receiptNumber,\n"
    "            branch: '',\n"
    "            year: '',\n"
    "            classroom: '',\n"
    "            section: '',\n"
    "            batchId: row.batchId || 'batch_1',\n"
    "            active: true,\n"
    "            pinHash: null,\n"
    "            createdAt: nowIso,\n"
    "            updatedAt: nowIso,\n"
    "          };"
)
print('old5 found:', old5 in content)
content = content.replace(old5, new5)

with open('server.ts', 'w', encoding='utf-8') as f:
    f.write(content)

print('All done.')
