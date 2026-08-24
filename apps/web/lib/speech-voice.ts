export function selectPreferredChineseVoice(voices: SpeechSynthesisVoice[], gender: "male" | "female" = "male") {
  const chineseVoices = voices.filter((voice) => voice.lang.toLowerCase().startsWith("zh"));
  if (!chineseVoices.length) return null;

  const naturalNames = [
    "premium",
    "enhanced",
    "natural",
    "neural",
    "mandarin",
    "普通话",
    "google",
    "microsoft"
  ];
  const maleNames = [
    "eddy",
    "reed",
    "rocko",
    "grandpa",
    "yunxi",
    "yunyang",
    "yunjian",
    "kangkang"
  ];
  const femaleNames = [
    "xiaoxiao",
    "xiaoyi",
    "tingting",
    "meijia",
    "shelley",
    "flo",
    "sandy",
    "grandma"
  ];
  const preferredNames = [...(gender === "female" ? femaleNames : maleNames), ...naturalNames];
  const otherGenderNames = gender === "female" ? maleNames : femaleNames;
  const discouragedNames = ["compact", "eloquence"];

  return chineseVoices
    .map((voice) => {
      const name = voice.name.toLowerCase();
      const score =
        preferredNames.reduce((total, keyword, index) => total + (name.includes(keyword) ? 40 - index : 0), 0) -
        otherGenderNames.reduce((total, keyword) => total + (name.includes(keyword) ? 14 : 0), 0) -
        discouragedNames.reduce((total, keyword) => total + (name.includes(keyword) ? 24 : 0), 0) +
        (voice.lang.toLowerCase() === "zh-cn" ? 18 : 0) +
        (voice.localService ? 2 : 0);
      return { score, voice };
    })
    .sort((a, b) => b.score - a.score)[0]?.voice ?? chineseVoices[0] ?? null;
}
