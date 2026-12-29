#!/usr/bin/env node
import { createInterface } from 'node:readline'
import { handleLine } from './server.js'

createInterface({ input: process.stdin }).on('line', (line) => {
  const response = handleLine(line)
  if (response) process.stdout.write(`${response}\n`)
})
