import type { STTProvider } from "./types";

export class DemoSTTProvider implements STTProvider {
  async transcribe() {
    return {
      text: "余童年丧父老母命弃举业学医谓可以养生可以济人且习一艺以成名尔父夙心也"
    };
  }
}
