// The HMIS dictionary download's header.
//
//   deno task test:files server/tests/indicator_download_columns_test.ts

import { assertEquals } from "@std/assert";
import { INDICATOR_DOWNLOAD_FILE_COLUMNS } from "lib";

Deno.test("the dictionary download names an indicator's id indicator_common_id, as the run extract and the HMIS data download do", () => {
  assertEquals(INDICATOR_DOWNLOAD_FILE_COLUMNS[0], "indicator_common_id");
});
