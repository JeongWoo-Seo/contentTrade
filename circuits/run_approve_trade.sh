#!/usr/bin/env bash
set -euo pipefail

# Run from any working directory; this script assumes it is beside package.json.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

INPUT_FILE="${1:-inputs/approve_trade_input.json}"
OUTPUT_DIR="builds/approve_trade"
PTAU_FILE="trustedSetup/pot14_final.ptau"

if [[ ! -f "$INPUT_FILE" ]]; then
  echo "Error: input file not found: $INPUT_FILE" >&2
  echo "Usage: npm run make_approve_trade" >&2
  exit 1
fi

if [[ ! -f "$PTAU_FILE" ]]; then
  echo "Error: Powers of Tau file not found: $PTAU_FILE" >&2
  exit 1
fi

echo "[1/8] Removing previous approve_trade build artifacts..."
rm -rf "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR"

echo "[2/8] Compiling approve_trade circuit..."
npm run circom_approve_trade

echo "[3/8] Running Groth16 setup..."
npx snarkjs groth16 setup \
  "$OUTPUT_DIR/approve_trade.r1cs" \
  "$PTAU_FILE" \
  "$OUTPUT_DIR/approve_trade_0000.zkey"

echo "[4/8] Contributing to the phase-2 zkey..."
npx snarkjs zkey contribute \
  "$OUTPUT_DIR/approve_trade_0000.zkey" \
  "$OUTPUT_DIR/approve_trade_final.zkey" \
  --name="Approve Trade" \
  -v

echo "[5/8] Exporting verification key..."
npx snarkjs zkey export verificationkey \
  "$OUTPUT_DIR/approve_trade_final.zkey" \
  "$OUTPUT_DIR/verification_key.json"

echo "[6/8] Exporting Solidity verifier..."
npx snarkjs zkey export solidityverifier \
  "$OUTPUT_DIR/approve_trade_final.zkey" \
  "$OUTPUT_DIR/Verifier.sol"

echo "[7/8] Calculating witness and generating proof..."
npx snarkjs wtns calculate \
  "$OUTPUT_DIR/approve_trade_js/approve_trade.wasm" \
  "$INPUT_FILE" \
  "$OUTPUT_DIR/witness.wtns"

npx snarkjs groth16 prove \
  "$OUTPUT_DIR/approve_trade_final.zkey" \
  "$OUTPUT_DIR/witness.wtns" \
  "$OUTPUT_DIR/proof.json" \
  "$OUTPUT_DIR/public.json"

echo "[8/8] Verifying proof..."
npx snarkjs groth16 verify \
  "$OUTPUT_DIR/verification_key.json" \
  "$OUTPUT_DIR/public.json" \
  "$OUTPUT_DIR/proof.json"

echo "approve_trade pipeline completed successfully."
echo "Artifacts: $OUTPUT_DIR"
