import sentences from "../../../data/classics/liaofan/sentences.json";

async function main() {
  for (const sentence of sentences) {
    console.log(`${sentence.id}: ${sentence.text}`);
    console.log(`  current: ${sentence.pinyin}`);
    console.log(
      sentence.pinyin_verified
        ? "  status: human verified"
        : "  status: generated draft, needs human review before publishing"
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
