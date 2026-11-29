/*
  OUR LITTLE STORY — СПИСОК ФОТОГРАФИЙ И ВИДЕО

  Добавляй сами файлы в папку: assets/memories/

  Затем добавляй их названия в список ниже:
  - type: "image" для фото
  - type: "video" для видео
  - file: точное имя файла вместе с расширением

  Порядок строк = порядок показа в фильме.
  Имена файлов могут быть любыми, регистр расширения не важен.
  Для фото можно менять duration (миллисекунды) и position.
*/

window.OUR_STORY_ITEMS = [
  {
    type: "image",
    file: "IMG_5791.jpeg",
    duration: 4500,
    position: "center"
  },
  {
    type: "image",
    file: "IMG_5792.jpeg",
    duration: 4500,
    position: "center"
  }

  // Пример добавления видео:
  // ,
  // {
  //   type: "video",
  //   file: "наше-видео.MP4"
  // }
];
