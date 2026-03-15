/**
 * Export ABI from contracts/out to packages/abi (C6).
 * Run after: cd contracts && forge build
 */
const fs = require('fs');
const path = require('path');

const CONTRACTS_OUT = path.join(__dirname, '../../../contracts/out');
const PACKAGES_ABI = path.join(__dirname, '..');

const contracts = ['ProposalRegistry'];

for (const name of contracts) {
  const inPath = path.join(CONTRACTS_OUT, `${name}.sol`, `${name}.json`);
  if (!fs.existsSync(inPath)) {
    console.warn(`Skip ${name}: not found at ${inPath}. Run "forge build" in contracts/ first.`);
    continue;
  }
  const artifact = JSON.parse(fs.readFileSync(inPath, 'utf8'));
  const outPath = path.join(PACKAGES_ABI, `${name}.json`);
  fs.writeFileSync(outPath, JSON.stringify(artifact.abi, null, 2));
  console.log(`Exported ${name} ABI -> ${outPath}`);
}
