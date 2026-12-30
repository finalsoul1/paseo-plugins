import { defineTranslations } from "@getpaseo/plugin/client";

export const messages = defineTranslations({
  resources: {
    en: {
      panelTitle: "Searchable HTML",
      findPlaceholder: "Find",
      findLabel: "Find in document",
      noResults: "No results",
      previous: "Previous match",
      next: "Next match",
      close: "Close find",
    },
    ko: {
      panelTitle: "HTML (검색)",
      findPlaceholder: "찾기",
      findLabel: "문서에서 찾기",
      noResults: "결과 없음",
      previous: "이전 결과",
      next: "다음 결과",
      close: "찾기 닫기",
    },
  },
});
