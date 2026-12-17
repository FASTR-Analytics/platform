// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { FontInfo } from "../types.ts";

type PantherFontOption =
  // Aeonik
  | "Aeonik_700_Italic"
  | "Aeonik_400_Italic"
  | "Aeonik_300"
  | "Aeonik_700"
  | "Aeonik_400"
  | "Aeonik_300_Italic"
  // Cambria
  | "Cambria_400_Italic"
  | "Cambria_400"
  | "Cambria_700"
  | "Cambria_700_Italic"
  // Die Grotesk A
  | "DieGroteskA_500"
  | "DieGroteskA_800_Italic"
  | "DieGroteskA_200_Italic"
  | "DieGroteskA_500_Italic"
  | "DieGroteskA_700"
  | "DieGroteskA_900"
  | "DieGroteskA_700_Italic"
  | "DieGroteskA_200"
  | "DieGroteskA_300_Italic"
  | "DieGroteskA_400"
  | "DieGroteskA_300"
  | "DieGroteskA_800"
  | "DieGroteskA_900_Italic"
  | "DieGroteskA_400_Italic"
  // Die Grotesk B
  | "DieGroteskB_900"
  | "DieGroteskB_300_Italic"
  | "DieGroteskB_500"
  | "DieGroteskB_500_Italic"
  | "DieGroteskB_200"
  | "DieGroteskB_800_Italic"
  | "DieGroteskB_900_Italic"
  | "DieGroteskB_400_Italic"
  | "DieGroteskB_200_Italic"
  | "DieGroteskB_700_Italic"
  | "DieGroteskB_300"
  | "DieGroteskB_800"
  | "DieGroteskB_400"
  | "DieGroteskB_700"
  // Die Grotesk C
  | "DieGroteskC_300_Italic"
  | "DieGroteskC_500_Italic"
  | "DieGroteskC_200"
  | "DieGroteskC_200_Italic"
  | "DieGroteskC_300"
  | "DieGroteskC_700_Italic"
  | "DieGroteskC_400"
  | "DieGroteskC_700"
  | "DieGroteskC_500"
  | "DieGroteskC_800"
  | "DieGroteskC_900"
  | "DieGroteskC_400_Italic"
  | "DieGroteskC_900_Italic"
  | "DieGroteskC_800_Italic"
  // Die Grotesk D
  | "DieGroteskD_300"
  | "DieGroteskD_200"
  | "DieGroteskD_200_Italic"
  | "DieGroteskD_900"
  | "DieGroteskD_500_Italic"
  | "DieGroteskD_700_Italic"
  | "DieGroteskD_900_Italic"
  | "DieGroteskD_500"
  | "DieGroteskD_700"
  | "DieGroteskD_400"
  | "DieGroteskD_800_Italic"
  | "DieGroteskD_400_Italic"
  | "DieGroteskD_300_Italic"
  | "DieGroteskD_800"
  // Fira Mono
  | "FiraMono_400"
  | "FiraMono_700"
  | "FiraMono_500"
  // Fira Sans
  | "FiraSans_700_Italic"
  | "FiraSans_800_Italic"
  | "FiraSans_900_Italic"
  | "FiraSans_100"
  | "FiraSans_200_Italic"
  | "FiraSans_300_Italic"
  | "FiraSans_300"
  | "FiraSans_400"
  | "FiraSans_500"
  | "FiraSans_600_Italic"
  | "FiraSans_700"
  | "FiraSans_200"
  | "FiraSans_600"
  | "FiraSans_100_Italic"
  | "FiraSans_500_Italic"
  | "FiraSans_900"
  | "FiraSans_800"
  | "FiraSans_400_Italic"
  // Fira Sans Condensed
  | "FiraSansCondensed_300"
  | "FiraSansCondensed_400_Italic"
  | "FiraSansCondensed_700"
  | "FiraSansCondensed_300_Italic"
  | "FiraSansCondensed_600"
  | "FiraSansCondensed_700_Italic"
  | "FiraSansCondensed_800_Italic"
  | "FiraSansCondensed_400"
  | "FiraSansCondensed_200"
  | "FiraSansCondensed_600_Italic"
  | "FiraSansCondensed_800"
  | "FiraSansCondensed_200_Italic"
  | "FiraSansCondensed_500"
  | "FiraSansCondensed_500_Italic"
  | "FiraSansCondensed_900"
  | "FiraSansCondensed_900_Italic"
  // Founders Grotesk
  | "FoundersGrotesk_400"
  | "FoundersGrotesk_500_Italic"
  | "FoundersGrotesk_300_Italic"
  | "FoundersGrotesk_300"
  | "FoundersGrotesk_600_Italic"
  | "FoundersGrotesk_700_Italic"
  | "FoundersGrotesk_700"
  | "FoundersGrotesk_600"
  | "FoundersGrotesk_400_Italic"
  | "FoundersGrotesk_500"
  // Founders Grotesk Cnd
  | "FoundersGroteskCnd_500"
  | "FoundersGroteskCnd_300"
  // Founders Grotesk Cnd SmB
  | "FoundersGroteskCndSmB_600"
  // Founders Grotesk Condensed
  | "FoundersGroteskCondensed_400"
  | "FoundersGroteskCondensed_700"
  // Founders Grotesk Mn
  | "FoundersGroteskMn_600"
  | "FoundersGroteskMn_300"
  | "FoundersGroteskMn_500"
  // Founders Grotesk Mono
  | "FoundersGroteskMono_400"
  | "FoundersGroteskMono_700"
  // Founders Grotesk Text
  | "FoundersGroteskText_700_Italic"
  | "FoundersGroteskText_400"
  | "FoundersGroteskText_700"
  | "FoundersGroteskText_500"
  | "FoundersGroteskText_300_Italic"
  | "FoundersGroteskText_400_Italic"
  | "FoundersGroteskText_500_Italic"
  | "FoundersGroteskText_300"
  // Founders Grotesk Text SemiBd
  | "FoundersGroteskTextSemiBd_600_Italic"
  | "FoundersGroteskTextSemiBd_600"
  // Founders Grotesk X-Cnd
  | "FoundersGroteskX-Cnd_300"
  | "FoundersGroteskX-Cnd_500"
  // Founders Grotesk X-Cnd SmB
  | "FoundersGroteskX-CndSmB_600"
  // Founders Grotesk X-Condensed
  | "FoundersGroteskX-Condensed_400"
  | "FoundersGroteskX-Condensed_700"
  // Geist
  | "Geist_800_Italic"
  | "Geist_300_Italic"
  | "Geist_400"
  | "Geist_900"
  | "Geist_700_Italic"
  | "Geist_300"
  | "Geist_200"
  | "Geist_500"
  | "Geist_100_Italic"
  | "Geist_500_Italic"
  | "Geist_900_Italic"
  | "Geist_700"
  | "Geist_600_Italic"
  | "Geist_400_Italic"
  | "Geist_200_Italic"
  | "Geist_800"
  | "Geist_100"
  | "Geist_600"
  // Geist Mono
  | "GeistMono_400_Italic"
  | "GeistMono_200_Italic"
  | "GeistMono_500_Italic"
  | "GeistMono_900"
  | "GeistMono_300_Italic"
  | "GeistMono_200"
  | "GeistMono_100_Italic"
  | "GeistMono_500"
  | "GeistMono_600"
  | "GeistMono_700_Italic"
  | "GeistMono_600_Italic"
  | "GeistMono_900_Italic"
  | "GeistMono_800"
  | "GeistMono_400"
  | "GeistMono_100"
  | "GeistMono_300"
  | "GeistMono_800_Italic"
  | "GeistMono_700"
  // Gibson
  | "Gibson_800"
  | "Gibson_600_Italic"
  | "Gibson_400_Italic"
  | "Gibson_300"
  | "Gibson_800_Italic"
  | "Gibson_300_Italic"
  | "Gibson_200"
  | "Gibson_100"
  | "Gibson_500_Italic"
  | "Gibson_400"
  | "Gibson_100_Italic"
  | "Gibson_900_Italic"
  | "Gibson_600"
  | "Gibson_700_Italic"
  | "Gibson_700"
  | "Gibson_900"
  | "Gibson_500"
  | "Gibson_200_Italic"
  // Gibson VF
  | "GibsonVF_100_Italic"
  | "GibsonVF_100"
  // IBM Plex Sans
  | "IBMPlexSans_300"
  | "IBMPlexSans_700_Italic"
  | "IBMPlexSans_100_Italic"
  | "IBMPlexSans_400"
  | "IBMPlexSans_700"
  | "IBMPlexSans_100"
  | "IBMPlexSans_300_Italic"
  | "IBMPlexSans_400_Italic"
  // IBM Plex Sans Condensed
  | "IBMPlexSansCondensed_200_Italic"
  | "IBMPlexSansCondensed_600_Italic"
  | "IBMPlexSansCondensed_200"
  | "IBMPlexSansCondensed_100_Italic"
  | "IBMPlexSansCondensed_300"
  | "IBMPlexSansCondensed_300_Italic"
  | "IBMPlexSansCondensed_500"
  | "IBMPlexSansCondensed_700_Italic"
  | "IBMPlexSansCondensed_400"
  | "IBMPlexSansCondensed_400_Italic"
  | "IBMPlexSansCondensed_600"
  | "IBMPlexSansCondensed_100"
  | "IBMPlexSansCondensed_700"
  | "IBMPlexSansCondensed_500_Italic"
  // IBM Plex Sans ExtLt
  | "IBMPlexSansExtLt_200"
  | "IBMPlexSansExtLt_200_Italic"
  // IBM Plex Sans Medm
  | "IBMPlexSansMedm_500_Italic"
  | "IBMPlexSansMedm_500"
  // IBM Plex Sans SmBld
  | "IBMPlexSansSmBld_600"
  | "IBMPlexSansSmBld_600_Italic"
  // IBM Plex Sans Text
  | "IBMPlexSansText_400"
  | "IBMPlexSansText_400_Italic"
  // Inter
  | "Inter_500"
  | "Inter_800"
  | "Inter_900"
  | "Inter_200_Italic"
  | "Inter_400"
  | "Inter_400_Italic"
  | "Inter_800_Italic"
  | "Inter_300"
  | "Inter_100"
  | "Inter_200"
  | "Inter_600"
  | "Inter_100_Italic"
  | "Inter_600_Italic"
  | "Inter_700"
  | "Inter_500_Italic"
  | "Inter_300_Italic"
  | "Inter_700_Italic"
  | "Inter_900_Italic"
  // Inter Display
  | "InterDisplay_300"
  | "InterDisplay_400_Italic"
  | "InterDisplay_900_Italic"
  | "InterDisplay_800_Italic"
  | "InterDisplay_200_Italic"
  | "InterDisplay_700"
  | "InterDisplay_800"
  | "InterDisplay_600_Italic"
  | "InterDisplay_100"
  | "InterDisplay_500"
  | "InterDisplay_200"
  | "InterDisplay_100_Italic"
  | "InterDisplay_600"
  | "InterDisplay_700_Italic"
  | "InterDisplay_500_Italic"
  | "InterDisplay_400"
  | "InterDisplay_900"
  | "InterDisplay_300_Italic"
  // Inter Variable
  | "InterVariable_400_Italic"
  | "InterVariable_400"
  // International Inter
  | "InternationalInter_400_Italic"
  | "InternationalInter_100"
  | "InternationalInter_100_Italic"
  | "InternationalInter_900"
  | "InternationalInter_700_Italic"
  | "InternationalInter_300_Italic"
  | "InternationalInter_700"
  | "InternationalInter_900_Italic"
  | "InternationalInter_800_Italic"
  | "InternationalInter_200_Italic"
  | "InternationalInter_500_Italic"
  | "InternationalInter_400"
  | "InternationalInter_200"
  | "InternationalInter_500"
  | "InternationalInter_800"
  | "InternationalInter_300"
  | "InternationalInter_600"
  | "InternationalInter_600_Italic"
  // Josefin Sans
  | "JosefinSans_500"
  | "JosefinSans_200_Italic"
  | "JosefinSans_600_Italic"
  | "JosefinSans_400"
  | "JosefinSans_400_Italic"
  | "JosefinSans_200"
  | "JosefinSans_600"
  | "JosefinSans_700"
  | "JosefinSans_300"
  | "JosefinSans_300_Italic"
  | "JosefinSans_700_Italic"
  | "JosefinSans_500_Italic"
  // Martina Plantijn
  | "MartinaPlantijn_700"
  // Merriweather
  | "Merriweather_700"
  | "Merriweather_400"
  | "Merriweather_700_Italic"
  | "Merriweather_300"
  | "Merriweather_900_Italic"
  | "Merriweather_900"
  | "Merriweather_400_Italic"
  | "Merriweather_300_Italic"
  // NaN Serf A Headline
  | "NaNSerfAHeadline_500"
  // NaN Serf B Headline
  | "NaNSerfBHeadline_500"
  // National 2
  | "National2_700_Italic"
  | "National2_800"
  | "National2_400_Italic"
  | "National2_900"
  | "National2_700"
  | "National2_400"
  // National 2 Narrow
  | "National2Narrow_400"
  | "National2Narrow_400_Italic"
  // Noto Sans
  | "NotoSans_400_Italic"
  | "NotoSans_400"
  | "NotoSans_700"
  | "NotoSans_900_Italic"
  | "NotoSans_500"
  | "NotoSans_800_Italic"
  | "NotoSans_900"
  | "NotoSans_100_Italic"
  | "NotoSans_100"
  | "NotoSans_200_Italic"
  | "NotoSans_600_Italic"
  | "NotoSans_800"
  | "NotoSans_700_Italic"
  | "NotoSans_300_Italic"
  | "NotoSans_300"
  | "NotoSans_600"
  | "NotoSans_500_Italic"
  | "NotoSans_200"
  // Noto Sans Ethiopic
  | "NotoSansEthiopic_600"
  | "NotoSansEthiopic_500"
  | "NotoSansEthiopic_300"
  | "NotoSansEthiopic_700"
  | "NotoSansEthiopic_200"
  | "NotoSansEthiopic_800"
  | "NotoSansEthiopic_400"
  | "NotoSansEthiopic_900"
  // Poppins
  | "Poppins_300"
  | "Poppins_600"
  | "Poppins_500"
  | "Poppins_500_Italic"
  | "Poppins_200_Italic"
  | "Poppins_400"
  | "Poppins_300_Italic"
  | "Poppins_700_Italic"
  | "Poppins_200"
  | "Poppins_800"
  | "Poppins_800_Italic"
  | "Poppins_700"
  | "Poppins_900_Italic"
  | "Poppins_600_Italic"
  | "Poppins_400_Italic"
  | "Poppins_900"
  // Pragati Narrow
  | "PragatiNarrow_700"
  | "PragatiNarrow_400"
  // Roboto
  | "Roboto_500"
  | "Roboto_300"
  | "Roboto_200"
  | "Roboto_400"
  | "Roboto_500_Italic"
  | "Roboto_900"
  | "Roboto_400_Italic"
  | "Roboto_300_Italic"
  | "Roboto_900_Italic"
  | "Roboto_700"
  | "Roboto_200_Italic"
  | "Roboto_700_Italic"
  // Roboto Condensed
  | "RobotoCondensed_700_Italic"
  | "RobotoCondensed_300"
  | "RobotoCondensed_300_Italic"
  | "RobotoCondensed_400"
  | "RobotoCondensed_400_Italic"
  | "RobotoCondensed_700"
  // Roboto Mono
  | "RobotoMono_500"
  | "RobotoMono_600"
  | "RobotoMono_700"
  | "RobotoMono_600_Italic"
  | "RobotoMono_400_Italic"
  | "RobotoMono_500_Italic"
  | "RobotoMono_200"
  | "RobotoMono_200_Italic"
  | "RobotoMono_400"
  | "RobotoMono_300"
  | "RobotoMono_300_Italic"
  | "RobotoMono_700_Italic"
  // Sarabun
  | "Sarabun_300"
  | "Sarabun_600_Italic"
  | "Sarabun_400_Italic"
  | "Sarabun_300_Italic"
  | "Sarabun_800_Italic"
  | "Sarabun_800"
  | "Sarabun_200"
  | "Sarabun_200_Italic"
  | "Sarabun_700_Italic"
  | "Sarabun_500"
  | "Sarabun_400"
  | "Sarabun_700"
  | "Sarabun_600"
  | "Sarabun_500_Italic"
  // Source Sans 3
  | "SourceSans3_300"
  | "SourceSans3_500_Italic"
  | "SourceSans3_700"
  | "SourceSans3_200_Italic"
  | "SourceSans3_800"
  | "SourceSans3_900_Italic"
  | "SourceSans3_900"
  | "SourceSans3_400"
  | "SourceSans3_600_Italic"
  | "SourceSans3_600"
  | "SourceSans3_800_Italic"
  | "SourceSans3_300_Italic"
  | "SourceSans3_400_Italic"
  | "SourceSans3_500"
  | "SourceSans3_700_Italic"
  | "SourceSans3_200"
  // Source Serif 4
  | "SourceSerif4_600_Italic"
  | "SourceSerif4_700"
  | "SourceSerif4_800"
  | "SourceSerif4_300_Italic"
  | "SourceSerif4_900"
  | "SourceSerif4_700_Italic"
  | "SourceSerif4_500_Italic"
  | "SourceSerif4_600"
  | "SourceSerif4_200"
  | "SourceSerif4_500"
  | "SourceSerif4_200_Italic"
  | "SourceSerif4_400_Italic"
  | "SourceSerif4_900_Italic"
  | "SourceSerif4_300"
  | "SourceSerif4_400"
  | "SourceSerif4_800_Italic"
  // Söhne
  | "Söhne_400_Italic"
  | "Söhne_300_Italic"
  | "Söhne_700"
  | "Söhne_500"
  | "Söhne_300"
  | "Söhne_400"
  | "Söhne_700_Italic"
  | "Söhne_500_Italic"
  // Tiempos Headline
  | "TiemposHeadline_500_Italic"
  | "TiemposHeadline_600"
  | "TiemposHeadline_700"
  | "TiemposHeadline_400"
  | "TiemposHeadline_500"
  | "TiemposHeadline_900"
  | "TiemposHeadline_900_Italic"
  | "TiemposHeadline_400_Italic"
  | "TiemposHeadline_600_Italic"
  | "TiemposHeadline_300"
  | "TiemposHeadline_700_Italic"
  | "TiemposHeadline_300_Italic"
  // Tiempos Text
  | "TiemposText_400_Italic"
  | "TiemposText_500_Italic"
  | "TiemposText_600_Italic"
  | "TiemposText_700"
  | "TiemposText_700_Italic"
  | "TiemposText_600"
  | "TiemposText_500"
  | "TiemposText_400";

export const PANTHER_FONTS: Record<PantherFontOption, FontInfo> = {
  // Aeonik
  Aeonik_700_Italic: {
    fontFamily: "Aeonik",
    weight: 700,
    italic: true,
  },
  Aeonik_400_Italic: {
    fontFamily: "Aeonik",
    weight: 400,
    italic: true,
  },
  Aeonik_300: {
    fontFamily: "Aeonik",
    weight: 300,
    italic: false,
  },
  Aeonik_700: {
    fontFamily: "Aeonik",
    weight: 700,
    italic: false,
  },
  Aeonik_400: {
    fontFamily: "Aeonik",
    weight: 400,
    italic: false,
  },
  Aeonik_300_Italic: {
    fontFamily: "Aeonik",
    weight: 300,
    italic: true,
  },

  // Cambria
  Cambria_400_Italic: {
    fontFamily: "Cambria",
    weight: 400,
    italic: true,
  },
  Cambria_400: {
    fontFamily: "Cambria",
    weight: 400,
    italic: false,
  },
  Cambria_700: {
    fontFamily: "Cambria",
    weight: 700,
    italic: false,
  },
  Cambria_700_Italic: {
    fontFamily: "Cambria",
    weight: 700,
    italic: true,
  },

  // Die Grotesk A
  DieGroteskA_500: {
    fontFamily: "Die Grotesk A",
    weight: 500,
    italic: false,
  },
  DieGroteskA_800_Italic: {
    fontFamily: "Die Grotesk A",
    weight: 800,
    italic: true,
  },
  DieGroteskA_200_Italic: {
    fontFamily: "Die Grotesk A",
    weight: 200,
    italic: true,
  },
  DieGroteskA_500_Italic: {
    fontFamily: "Die Grotesk A",
    weight: 500,
    italic: true,
  },
  DieGroteskA_700: {
    fontFamily: "Die Grotesk A",
    weight: 700,
    italic: false,
  },
  DieGroteskA_900: {
    fontFamily: "Die Grotesk A",
    weight: 900,
    italic: false,
  },
  DieGroteskA_700_Italic: {
    fontFamily: "Die Grotesk A",
    weight: 700,
    italic: true,
  },
  DieGroteskA_200: {
    fontFamily: "Die Grotesk A",
    weight: 200,
    italic: false,
  },
  DieGroteskA_300_Italic: {
    fontFamily: "Die Grotesk A",
    weight: 300,
    italic: true,
  },
  DieGroteskA_400: {
    fontFamily: "Die Grotesk A",
    weight: 400,
    italic: false,
  },
  DieGroteskA_300: {
    fontFamily: "Die Grotesk A",
    weight: 300,
    italic: false,
  },
  DieGroteskA_800: {
    fontFamily: "Die Grotesk A",
    weight: 800,
    italic: false,
  },
  DieGroteskA_900_Italic: {
    fontFamily: "Die Grotesk A",
    weight: 900,
    italic: true,
  },
  DieGroteskA_400_Italic: {
    fontFamily: "Die Grotesk A",
    weight: 400,
    italic: true,
  },

  // Die Grotesk B
  DieGroteskB_900: {
    fontFamily: "Die Grotesk B",
    weight: 900,
    italic: false,
  },
  DieGroteskB_300_Italic: {
    fontFamily: "Die Grotesk B",
    weight: 300,
    italic: true,
  },
  DieGroteskB_500: {
    fontFamily: "Die Grotesk B",
    weight: 500,
    italic: false,
  },
  DieGroteskB_500_Italic: {
    fontFamily: "Die Grotesk B",
    weight: 500,
    italic: true,
  },
  DieGroteskB_200: {
    fontFamily: "Die Grotesk B",
    weight: 200,
    italic: false,
  },
  DieGroteskB_800_Italic: {
    fontFamily: "Die Grotesk B",
    weight: 800,
    italic: true,
  },
  DieGroteskB_900_Italic: {
    fontFamily: "Die Grotesk B",
    weight: 900,
    italic: true,
  },
  DieGroteskB_400_Italic: {
    fontFamily: "Die Grotesk B",
    weight: 400,
    italic: true,
  },
  DieGroteskB_200_Italic: {
    fontFamily: "Die Grotesk B",
    weight: 200,
    italic: true,
  },
  DieGroteskB_700_Italic: {
    fontFamily: "Die Grotesk B",
    weight: 700,
    italic: true,
  },
  DieGroteskB_300: {
    fontFamily: "Die Grotesk B",
    weight: 300,
    italic: false,
  },
  DieGroteskB_800: {
    fontFamily: "Die Grotesk B",
    weight: 800,
    italic: false,
  },
  DieGroteskB_400: {
    fontFamily: "Die Grotesk B",
    weight: 400,
    italic: false,
  },
  DieGroteskB_700: {
    fontFamily: "Die Grotesk B",
    weight: 700,
    italic: false,
  },

  // Die Grotesk C
  DieGroteskC_300_Italic: {
    fontFamily: "Die Grotesk C",
    weight: 300,
    italic: true,
  },
  DieGroteskC_500_Italic: {
    fontFamily: "Die Grotesk C",
    weight: 500,
    italic: true,
  },
  DieGroteskC_200: {
    fontFamily: "Die Grotesk C",
    weight: 200,
    italic: false,
  },
  DieGroteskC_200_Italic: {
    fontFamily: "Die Grotesk C",
    weight: 200,
    italic: true,
  },
  DieGroteskC_300: {
    fontFamily: "Die Grotesk C",
    weight: 300,
    italic: false,
  },
  DieGroteskC_700_Italic: {
    fontFamily: "Die Grotesk C",
    weight: 700,
    italic: true,
  },
  DieGroteskC_400: {
    fontFamily: "Die Grotesk C",
    weight: 400,
    italic: false,
  },
  DieGroteskC_700: {
    fontFamily: "Die Grotesk C",
    weight: 700,
    italic: false,
  },
  DieGroteskC_500: {
    fontFamily: "Die Grotesk C",
    weight: 500,
    italic: false,
  },
  DieGroteskC_800: {
    fontFamily: "Die Grotesk C",
    weight: 800,
    italic: false,
  },
  DieGroteskC_900: {
    fontFamily: "Die Grotesk C",
    weight: 900,
    italic: false,
  },
  DieGroteskC_400_Italic: {
    fontFamily: "Die Grotesk C",
    weight: 400,
    italic: true,
  },
  DieGroteskC_900_Italic: {
    fontFamily: "Die Grotesk C",
    weight: 900,
    italic: true,
  },
  DieGroteskC_800_Italic: {
    fontFamily: "Die Grotesk C",
    weight: 800,
    italic: true,
  },

  // Die Grotesk D
  DieGroteskD_300: {
    fontFamily: "Die Grotesk D",
    weight: 300,
    italic: false,
  },
  DieGroteskD_200: {
    fontFamily: "Die Grotesk D",
    weight: 200,
    italic: false,
  },
  DieGroteskD_200_Italic: {
    fontFamily: "Die Grotesk D",
    weight: 200,
    italic: true,
  },
  DieGroteskD_900: {
    fontFamily: "Die Grotesk D",
    weight: 900,
    italic: false,
  },
  DieGroteskD_500_Italic: {
    fontFamily: "Die Grotesk D",
    weight: 500,
    italic: true,
  },
  DieGroteskD_700_Italic: {
    fontFamily: "Die Grotesk D",
    weight: 700,
    italic: true,
  },
  DieGroteskD_900_Italic: {
    fontFamily: "Die Grotesk D",
    weight: 900,
    italic: true,
  },
  DieGroteskD_500: {
    fontFamily: "Die Grotesk D",
    weight: 500,
    italic: false,
  },
  DieGroteskD_700: {
    fontFamily: "Die Grotesk D",
    weight: 700,
    italic: false,
  },
  DieGroteskD_400: {
    fontFamily: "Die Grotesk D",
    weight: 400,
    italic: false,
  },
  DieGroteskD_800_Italic: {
    fontFamily: "Die Grotesk D",
    weight: 800,
    italic: true,
  },
  DieGroteskD_400_Italic: {
    fontFamily: "Die Grotesk D",
    weight: 400,
    italic: true,
  },
  DieGroteskD_300_Italic: {
    fontFamily: "Die Grotesk D",
    weight: 300,
    italic: true,
  },
  DieGroteskD_800: {
    fontFamily: "Die Grotesk D",
    weight: 800,
    italic: false,
  },

  // Fira Mono
  FiraMono_400: {
    fontFamily: "Fira Mono",
    weight: 400,
    italic: false,
  },
  FiraMono_700: {
    fontFamily: "Fira Mono",
    weight: 700,
    italic: false,
  },
  FiraMono_500: {
    fontFamily: "Fira Mono",
    weight: 500,
    italic: false,
  },

  // Fira Sans
  FiraSans_700_Italic: {
    fontFamily: "Fira Sans",
    weight: 700,
    italic: true,
  },
  FiraSans_800_Italic: {
    fontFamily: "Fira Sans",
    weight: 800,
    italic: true,
  },
  FiraSans_900_Italic: {
    fontFamily: "Fira Sans",
    weight: 900,
    italic: true,
  },
  FiraSans_100: {
    fontFamily: "Fira Sans",
    weight: 100,
    italic: false,
  },
  FiraSans_200_Italic: {
    fontFamily: "Fira Sans",
    weight: 200,
    italic: true,
  },
  FiraSans_300_Italic: {
    fontFamily: "Fira Sans",
    weight: 300,
    italic: true,
  },
  FiraSans_300: {
    fontFamily: "Fira Sans",
    weight: 300,
    italic: false,
  },
  FiraSans_400: {
    fontFamily: "Fira Sans",
    weight: 400,
    italic: false,
  },
  FiraSans_500: {
    fontFamily: "Fira Sans",
    weight: 500,
    italic: false,
  },
  FiraSans_600_Italic: {
    fontFamily: "Fira Sans",
    weight: 600,
    italic: true,
  },
  FiraSans_700: {
    fontFamily: "Fira Sans",
    weight: 700,
    italic: false,
  },
  FiraSans_200: {
    fontFamily: "Fira Sans",
    weight: 200,
    italic: false,
  },
  FiraSans_600: {
    fontFamily: "Fira Sans",
    weight: 600,
    italic: false,
  },
  FiraSans_100_Italic: {
    fontFamily: "Fira Sans",
    weight: 100,
    italic: true,
  },
  FiraSans_500_Italic: {
    fontFamily: "Fira Sans",
    weight: 500,
    italic: true,
  },
  FiraSans_900: {
    fontFamily: "Fira Sans",
    weight: 900,
    italic: false,
  },
  FiraSans_800: {
    fontFamily: "Fira Sans",
    weight: 800,
    italic: false,
  },
  FiraSans_400_Italic: {
    fontFamily: "Fira Sans",
    weight: 400,
    italic: true,
  },

  // Fira Sans Condensed
  FiraSansCondensed_300: {
    fontFamily: "Fira Sans Condensed",
    weight: 300,
    italic: false,
  },
  FiraSansCondensed_400_Italic: {
    fontFamily: "Fira Sans Condensed",
    weight: 400,
    italic: true,
  },
  FiraSansCondensed_700: {
    fontFamily: "Fira Sans Condensed",
    weight: 700,
    italic: false,
  },
  FiraSansCondensed_300_Italic: {
    fontFamily: "Fira Sans Condensed",
    weight: 300,
    italic: true,
  },
  FiraSansCondensed_600: {
    fontFamily: "Fira Sans Condensed",
    weight: 600,
    italic: false,
  },
  FiraSansCondensed_700_Italic: {
    fontFamily: "Fira Sans Condensed",
    weight: 700,
    italic: true,
  },
  FiraSansCondensed_800_Italic: {
    fontFamily: "Fira Sans Condensed",
    weight: 800,
    italic: true,
  },
  FiraSansCondensed_400: {
    fontFamily: "Fira Sans Condensed",
    weight: 400,
    italic: false,
  },
  FiraSansCondensed_200: {
    fontFamily: "Fira Sans Condensed",
    weight: 200,
    italic: false,
  },
  FiraSansCondensed_600_Italic: {
    fontFamily: "Fira Sans Condensed",
    weight: 600,
    italic: true,
  },
  FiraSansCondensed_800: {
    fontFamily: "Fira Sans Condensed",
    weight: 800,
    italic: false,
  },
  FiraSansCondensed_200_Italic: {
    fontFamily: "Fira Sans Condensed",
    weight: 200,
    italic: true,
  },
  FiraSansCondensed_500: {
    fontFamily: "Fira Sans Condensed",
    weight: 500,
    italic: false,
  },
  FiraSansCondensed_500_Italic: {
    fontFamily: "Fira Sans Condensed",
    weight: 500,
    italic: true,
  },
  FiraSansCondensed_900: {
    fontFamily: "Fira Sans Condensed",
    weight: 900,
    italic: false,
  },
  FiraSansCondensed_900_Italic: {
    fontFamily: "Fira Sans Condensed",
    weight: 900,
    italic: true,
  },

  // Founders Grotesk
  FoundersGrotesk_400: {
    fontFamily: "Founders Grotesk",
    weight: 400,
    italic: false,
  },
  FoundersGrotesk_500_Italic: {
    fontFamily: "Founders Grotesk",
    weight: 500,
    italic: true,
  },
  FoundersGrotesk_300_Italic: {
    fontFamily: "Founders Grotesk",
    weight: 300,
    italic: true,
  },
  FoundersGrotesk_300: {
    fontFamily: "Founders Grotesk",
    weight: 300,
    italic: false,
  },
  FoundersGrotesk_600_Italic: {
    fontFamily: "Founders Grotesk",
    weight: 600,
    italic: true,
  },
  FoundersGrotesk_700_Italic: {
    fontFamily: "Founders Grotesk",
    weight: 700,
    italic: true,
  },
  FoundersGrotesk_700: {
    fontFamily: "Founders Grotesk",
    weight: 700,
    italic: false,
  },
  FoundersGrotesk_600: {
    fontFamily: "Founders Grotesk",
    weight: 600,
    italic: false,
  },
  FoundersGrotesk_400_Italic: {
    fontFamily: "Founders Grotesk",
    weight: 400,
    italic: true,
  },
  FoundersGrotesk_500: {
    fontFamily: "Founders Grotesk",
    weight: 500,
    italic: false,
  },

  // Founders Grotesk Cnd
  FoundersGroteskCnd_500: {
    fontFamily: "Founders Grotesk Cnd",
    weight: 500,
    italic: false,
  },
  FoundersGroteskCnd_300: {
    fontFamily: "Founders Grotesk Cnd",
    weight: 300,
    italic: false,
  },

  // Founders Grotesk Cnd SmB
  FoundersGroteskCndSmB_600: {
    fontFamily: "Founders Grotesk Cnd SmB",
    weight: 600,
    italic: false,
  },

  // Founders Grotesk Condensed
  FoundersGroteskCondensed_400: {
    fontFamily: "Founders Grotesk Condensed",
    weight: 400,
    italic: false,
  },
  FoundersGroteskCondensed_700: {
    fontFamily: "Founders Grotesk Condensed",
    weight: 700,
    italic: false,
  },

  // Founders Grotesk Mn
  FoundersGroteskMn_600: {
    fontFamily: "Founders Grotesk Mn",
    weight: 600,
    italic: false,
  },
  FoundersGroteskMn_300: {
    fontFamily: "Founders Grotesk Mn",
    weight: 300,
    italic: false,
  },
  FoundersGroteskMn_500: {
    fontFamily: "Founders Grotesk Mn",
    weight: 500,
    italic: false,
  },

  // Founders Grotesk Mono
  FoundersGroteskMono_400: {
    fontFamily: "Founders Grotesk Mono",
    weight: 400,
    italic: false,
  },
  FoundersGroteskMono_700: {
    fontFamily: "Founders Grotesk Mono",
    weight: 700,
    italic: false,
  },

  // Founders Grotesk Text
  FoundersGroteskText_700_Italic: {
    fontFamily: "Founders Grotesk Text",
    weight: 700,
    italic: true,
  },
  FoundersGroteskText_400: {
    fontFamily: "Founders Grotesk Text",
    weight: 400,
    italic: false,
  },
  FoundersGroteskText_700: {
    fontFamily: "Founders Grotesk Text",
    weight: 700,
    italic: false,
  },
  FoundersGroteskText_500: {
    fontFamily: "Founders Grotesk Text",
    weight: 500,
    italic: false,
  },
  FoundersGroteskText_300_Italic: {
    fontFamily: "Founders Grotesk Text",
    weight: 300,
    italic: true,
  },
  FoundersGroteskText_400_Italic: {
    fontFamily: "Founders Grotesk Text",
    weight: 400,
    italic: true,
  },
  FoundersGroteskText_500_Italic: {
    fontFamily: "Founders Grotesk Text",
    weight: 500,
    italic: true,
  },
  FoundersGroteskText_300: {
    fontFamily: "Founders Grotesk Text",
    weight: 300,
    italic: false,
  },

  // Founders Grotesk Text SemiBd
  FoundersGroteskTextSemiBd_600_Italic: {
    fontFamily: "Founders Grotesk Text SemiBd",
    weight: 600,
    italic: true,
  },
  FoundersGroteskTextSemiBd_600: {
    fontFamily: "Founders Grotesk Text SemiBd",
    weight: 600,
    italic: false,
  },

  // Founders Grotesk X-Cnd
  "FoundersGroteskX-Cnd_300": {
    fontFamily: "Founders Grotesk X-Cnd",
    weight: 300,
    italic: false,
  },
  "FoundersGroteskX-Cnd_500": {
    fontFamily: "Founders Grotesk X-Cnd",
    weight: 500,
    italic: false,
  },

  // Founders Grotesk X-Cnd SmB
  "FoundersGroteskX-CndSmB_600": {
    fontFamily: "Founders Grotesk X-Cnd SmB",
    weight: 600,
    italic: false,
  },

  // Founders Grotesk X-Condensed
  "FoundersGroteskX-Condensed_400": {
    fontFamily: "Founders Grotesk X-Condensed",
    weight: 400,
    italic: false,
  },
  "FoundersGroteskX-Condensed_700": {
    fontFamily: "Founders Grotesk X-Condensed",
    weight: 700,
    italic: false,
  },

  // Geist
  Geist_800_Italic: {
    fontFamily: "Geist",
    weight: 800,
    italic: true,
  },
  Geist_300_Italic: {
    fontFamily: "Geist",
    weight: 300,
    italic: true,
  },
  Geist_400: {
    fontFamily: "Geist",
    weight: 400,
    italic: false,
  },
  Geist_900: {
    fontFamily: "Geist",
    weight: 900,
    italic: false,
  },
  Geist_700_Italic: {
    fontFamily: "Geist",
    weight: 700,
    italic: true,
  },
  Geist_300: {
    fontFamily: "Geist",
    weight: 300,
    italic: false,
  },
  Geist_200: {
    fontFamily: "Geist",
    weight: 200,
    italic: false,
  },
  Geist_500: {
    fontFamily: "Geist",
    weight: 500,
    italic: false,
  },
  Geist_100_Italic: {
    fontFamily: "Geist",
    weight: 100,
    italic: true,
  },
  Geist_500_Italic: {
    fontFamily: "Geist",
    weight: 500,
    italic: true,
  },
  Geist_900_Italic: {
    fontFamily: "Geist",
    weight: 900,
    italic: true,
  },
  Geist_700: {
    fontFamily: "Geist",
    weight: 700,
    italic: false,
  },
  Geist_600_Italic: {
    fontFamily: "Geist",
    weight: 600,
    italic: true,
  },
  Geist_400_Italic: {
    fontFamily: "Geist",
    weight: 400,
    italic: true,
  },
  Geist_200_Italic: {
    fontFamily: "Geist",
    weight: 200,
    italic: true,
  },
  Geist_800: {
    fontFamily: "Geist",
    weight: 800,
    italic: false,
  },
  Geist_100: {
    fontFamily: "Geist",
    weight: 100,
    italic: false,
  },
  Geist_600: {
    fontFamily: "Geist",
    weight: 600,
    italic: false,
  },

  // Geist Mono
  GeistMono_400_Italic: {
    fontFamily: "Geist Mono",
    weight: 400,
    italic: true,
  },
  GeistMono_200_Italic: {
    fontFamily: "Geist Mono",
    weight: 200,
    italic: true,
  },
  GeistMono_500_Italic: {
    fontFamily: "Geist Mono",
    weight: 500,
    italic: true,
  },
  GeistMono_900: {
    fontFamily: "Geist Mono",
    weight: 900,
    italic: false,
  },
  GeistMono_300_Italic: {
    fontFamily: "Geist Mono",
    weight: 300,
    italic: true,
  },
  GeistMono_200: {
    fontFamily: "Geist Mono",
    weight: 200,
    italic: false,
  },
  GeistMono_100_Italic: {
    fontFamily: "Geist Mono",
    weight: 100,
    italic: true,
  },
  GeistMono_500: {
    fontFamily: "Geist Mono",
    weight: 500,
    italic: false,
  },
  GeistMono_600: {
    fontFamily: "Geist Mono",
    weight: 600,
    italic: false,
  },
  GeistMono_700_Italic: {
    fontFamily: "Geist Mono",
    weight: 700,
    italic: true,
  },
  GeistMono_600_Italic: {
    fontFamily: "Geist Mono",
    weight: 600,
    italic: true,
  },
  GeistMono_900_Italic: {
    fontFamily: "Geist Mono",
    weight: 900,
    italic: true,
  },
  GeistMono_800: {
    fontFamily: "Geist Mono",
    weight: 800,
    italic: false,
  },
  GeistMono_400: {
    fontFamily: "Geist Mono",
    weight: 400,
    italic: false,
  },
  GeistMono_100: {
    fontFamily: "Geist Mono",
    weight: 100,
    italic: false,
  },
  GeistMono_300: {
    fontFamily: "Geist Mono",
    weight: 300,
    italic: false,
  },
  GeistMono_800_Italic: {
    fontFamily: "Geist Mono",
    weight: 800,
    italic: true,
  },
  GeistMono_700: {
    fontFamily: "Geist Mono",
    weight: 700,
    italic: false,
  },

  // Gibson
  Gibson_800: {
    fontFamily: "Gibson",
    weight: 800,
    italic: false,
  },
  Gibson_600_Italic: {
    fontFamily: "Gibson",
    weight: 600,
    italic: true,
  },
  Gibson_400_Italic: {
    fontFamily: "Gibson",
    weight: 400,
    italic: true,
  },
  Gibson_300: {
    fontFamily: "Gibson",
    weight: 300,
    italic: false,
  },
  Gibson_800_Italic: {
    fontFamily: "Gibson",
    weight: 800,
    italic: true,
  },
  Gibson_300_Italic: {
    fontFamily: "Gibson",
    weight: 300,
    italic: true,
  },
  Gibson_200: {
    fontFamily: "Gibson",
    weight: 200,
    italic: false,
  },
  Gibson_100: {
    fontFamily: "Gibson",
    weight: 100,
    italic: false,
  },
  Gibson_500_Italic: {
    fontFamily: "Gibson",
    weight: 500,
    italic: true,
  },
  Gibson_400: {
    fontFamily: "Gibson",
    weight: 400,
    italic: false,
  },
  Gibson_100_Italic: {
    fontFamily: "Gibson",
    weight: 100,
    italic: true,
  },
  Gibson_900_Italic: {
    fontFamily: "Gibson",
    weight: 900,
    italic: true,
  },
  Gibson_600: {
    fontFamily: "Gibson",
    weight: 600,
    italic: false,
  },
  Gibson_700_Italic: {
    fontFamily: "Gibson",
    weight: 700,
    italic: true,
  },
  Gibson_700: {
    fontFamily: "Gibson",
    weight: 700,
    italic: false,
  },
  Gibson_900: {
    fontFamily: "Gibson",
    weight: 900,
    italic: false,
  },
  Gibson_500: {
    fontFamily: "Gibson",
    weight: 500,
    italic: false,
  },
  Gibson_200_Italic: {
    fontFamily: "Gibson",
    weight: 200,
    italic: true,
  },

  // Gibson VF
  GibsonVF_100_Italic: {
    fontFamily: "Gibson VF",
    weight: 100,
    italic: true,
  },
  GibsonVF_100: {
    fontFamily: "Gibson VF",
    weight: 100,
    italic: false,
  },

  // IBM Plex Sans
  IBMPlexSans_300: {
    fontFamily: "IBM Plex Sans",
    weight: 300,
    italic: false,
  },
  IBMPlexSans_700_Italic: {
    fontFamily: "IBM Plex Sans",
    weight: 700,
    italic: true,
  },
  IBMPlexSans_100_Italic: {
    fontFamily: "IBM Plex Sans",
    weight: 100,
    italic: true,
  },
  IBMPlexSans_400: {
    fontFamily: "IBM Plex Sans",
    weight: 400,
    italic: false,
  },
  IBMPlexSans_700: {
    fontFamily: "IBM Plex Sans",
    weight: 700,
    italic: false,
  },
  IBMPlexSans_100: {
    fontFamily: "IBM Plex Sans",
    weight: 100,
    italic: false,
  },
  IBMPlexSans_300_Italic: {
    fontFamily: "IBM Plex Sans",
    weight: 300,
    italic: true,
  },
  IBMPlexSans_400_Italic: {
    fontFamily: "IBM Plex Sans",
    weight: 400,
    italic: true,
  },

  // IBM Plex Sans Condensed
  IBMPlexSansCondensed_200_Italic: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 200,
    italic: true,
  },
  IBMPlexSansCondensed_600_Italic: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 600,
    italic: true,
  },
  IBMPlexSansCondensed_200: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 200,
    italic: false,
  },
  IBMPlexSansCondensed_100_Italic: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 100,
    italic: true,
  },
  IBMPlexSansCondensed_300: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 300,
    italic: false,
  },
  IBMPlexSansCondensed_300_Italic: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 300,
    italic: true,
  },
  IBMPlexSansCondensed_500: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 500,
    italic: false,
  },
  IBMPlexSansCondensed_700_Italic: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 700,
    italic: true,
  },
  IBMPlexSansCondensed_400: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 400,
    italic: false,
  },
  IBMPlexSansCondensed_400_Italic: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 400,
    italic: true,
  },
  IBMPlexSansCondensed_600: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 600,
    italic: false,
  },
  IBMPlexSansCondensed_100: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 100,
    italic: false,
  },
  IBMPlexSansCondensed_700: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 700,
    italic: false,
  },
  IBMPlexSansCondensed_500_Italic: {
    fontFamily: "IBM Plex Sans Condensed",
    weight: 500,
    italic: true,
  },

  // IBM Plex Sans ExtLt
  IBMPlexSansExtLt_200: {
    fontFamily: "IBM Plex Sans ExtLt",
    weight: 200,
    italic: false,
  },
  IBMPlexSansExtLt_200_Italic: {
    fontFamily: "IBM Plex Sans ExtLt",
    weight: 200,
    italic: true,
  },

  // IBM Plex Sans Medm
  IBMPlexSansMedm_500_Italic: {
    fontFamily: "IBM Plex Sans Medm",
    weight: 500,
    italic: true,
  },
  IBMPlexSansMedm_500: {
    fontFamily: "IBM Plex Sans Medm",
    weight: 500,
    italic: false,
  },

  // IBM Plex Sans SmBld
  IBMPlexSansSmBld_600: {
    fontFamily: "IBM Plex Sans SmBld",
    weight: 600,
    italic: false,
  },
  IBMPlexSansSmBld_600_Italic: {
    fontFamily: "IBM Plex Sans SmBld",
    weight: 600,
    italic: true,
  },

  // IBM Plex Sans Text
  IBMPlexSansText_400: {
    fontFamily: "IBM Plex Sans Text",
    weight: 400,
    italic: false,
  },
  IBMPlexSansText_400_Italic: {
    fontFamily: "IBM Plex Sans Text",
    weight: 400,
    italic: true,
  },

  // Inter
  Inter_500: {
    fontFamily: "Inter",
    weight: 500,
    italic: false,
  },
  Inter_800: {
    fontFamily: "Inter",
    weight: 800,
    italic: false,
  },
  Inter_900: {
    fontFamily: "Inter",
    weight: 900,
    italic: false,
  },
  Inter_200_Italic: {
    fontFamily: "Inter",
    weight: 200,
    italic: true,
  },
  Inter_400: {
    fontFamily: "Inter",
    weight: 400,
    italic: false,
  },
  Inter_400_Italic: {
    fontFamily: "Inter",
    weight: 400,
    italic: true,
  },
  Inter_800_Italic: {
    fontFamily: "Inter",
    weight: 800,
    italic: true,
  },
  Inter_300: {
    fontFamily: "Inter",
    weight: 300,
    italic: false,
  },
  Inter_100: {
    fontFamily: "Inter",
    weight: 100,
    italic: false,
  },
  Inter_200: {
    fontFamily: "Inter",
    weight: 200,
    italic: false,
  },
  Inter_600: {
    fontFamily: "Inter",
    weight: 600,
    italic: false,
  },
  Inter_100_Italic: {
    fontFamily: "Inter",
    weight: 100,
    italic: true,
  },
  Inter_600_Italic: {
    fontFamily: "Inter",
    weight: 600,
    italic: true,
  },
  Inter_700: {
    fontFamily: "Inter",
    weight: 700,
    italic: false,
  },
  Inter_500_Italic: {
    fontFamily: "Inter",
    weight: 500,
    italic: true,
  },
  Inter_300_Italic: {
    fontFamily: "Inter",
    weight: 300,
    italic: true,
  },
  Inter_700_Italic: {
    fontFamily: "Inter",
    weight: 700,
    italic: true,
  },
  Inter_900_Italic: {
    fontFamily: "Inter",
    weight: 900,
    italic: true,
  },

  // Inter Display
  InterDisplay_300: {
    fontFamily: "Inter Display",
    weight: 300,
    italic: false,
  },
  InterDisplay_400_Italic: {
    fontFamily: "Inter Display",
    weight: 400,
    italic: true,
  },
  InterDisplay_900_Italic: {
    fontFamily: "Inter Display",
    weight: 900,
    italic: true,
  },
  InterDisplay_800_Italic: {
    fontFamily: "Inter Display",
    weight: 800,
    italic: true,
  },
  InterDisplay_200_Italic: {
    fontFamily: "Inter Display",
    weight: 200,
    italic: true,
  },
  InterDisplay_700: {
    fontFamily: "Inter Display",
    weight: 700,
    italic: false,
  },
  InterDisplay_800: {
    fontFamily: "Inter Display",
    weight: 800,
    italic: false,
  },
  InterDisplay_600_Italic: {
    fontFamily: "Inter Display",
    weight: 600,
    italic: true,
  },
  InterDisplay_100: {
    fontFamily: "Inter Display",
    weight: 100,
    italic: false,
  },
  InterDisplay_500: {
    fontFamily: "Inter Display",
    weight: 500,
    italic: false,
  },
  InterDisplay_200: {
    fontFamily: "Inter Display",
    weight: 200,
    italic: false,
  },
  InterDisplay_100_Italic: {
    fontFamily: "Inter Display",
    weight: 100,
    italic: true,
  },
  InterDisplay_600: {
    fontFamily: "Inter Display",
    weight: 600,
    italic: false,
  },
  InterDisplay_700_Italic: {
    fontFamily: "Inter Display",
    weight: 700,
    italic: true,
  },
  InterDisplay_500_Italic: {
    fontFamily: "Inter Display",
    weight: 500,
    italic: true,
  },
  InterDisplay_400: {
    fontFamily: "Inter Display",
    weight: 400,
    italic: false,
  },
  InterDisplay_900: {
    fontFamily: "Inter Display",
    weight: 900,
    italic: false,
  },
  InterDisplay_300_Italic: {
    fontFamily: "Inter Display",
    weight: 300,
    italic: true,
  },

  // Inter Variable
  InterVariable_400_Italic: {
    fontFamily: "Inter Variable",
    weight: 400,
    italic: true,
  },
  InterVariable_400: {
    fontFamily: "Inter Variable",
    weight: 400,
    italic: false,
  },

  // International Inter
  InternationalInter_400_Italic: {
    fontFamily: "International Inter",
    weight: 400,
    italic: true,
  },
  InternationalInter_100: {
    fontFamily: "International Inter",
    weight: 100,
    italic: false,
  },
  InternationalInter_100_Italic: {
    fontFamily: "International Inter",
    weight: 100,
    italic: true,
  },
  InternationalInter_900: {
    fontFamily: "International Inter",
    weight: 900,
    italic: false,
  },
  InternationalInter_700_Italic: {
    fontFamily: "International Inter",
    weight: 700,
    italic: true,
  },
  InternationalInter_300_Italic: {
    fontFamily: "International Inter",
    weight: 300,
    italic: true,
  },
  InternationalInter_700: {
    fontFamily: "International Inter",
    weight: 700,
    italic: false,
  },
  InternationalInter_900_Italic: {
    fontFamily: "International Inter",
    weight: 900,
    italic: true,
  },
  InternationalInter_800_Italic: {
    fontFamily: "International Inter",
    weight: 800,
    italic: true,
  },
  InternationalInter_200_Italic: {
    fontFamily: "International Inter",
    weight: 200,
    italic: true,
  },
  InternationalInter_500_Italic: {
    fontFamily: "International Inter",
    weight: 500,
    italic: true,
  },
  InternationalInter_400: {
    fontFamily: "International Inter",
    weight: 400,
    italic: false,
  },
  InternationalInter_200: {
    fontFamily: "International Inter",
    weight: 200,
    italic: false,
  },
  InternationalInter_500: {
    fontFamily: "International Inter",
    weight: 500,
    italic: false,
  },
  InternationalInter_800: {
    fontFamily: "International Inter",
    weight: 800,
    italic: false,
  },
  InternationalInter_300: {
    fontFamily: "International Inter",
    weight: 300,
    italic: false,
  },
  InternationalInter_600: {
    fontFamily: "International Inter",
    weight: 600,
    italic: false,
  },
  InternationalInter_600_Italic: {
    fontFamily: "International Inter",
    weight: 600,
    italic: true,
  },

  // Josefin Sans
  JosefinSans_500: {
    fontFamily: "Josefin Sans",
    weight: 500,
    italic: false,
  },
  JosefinSans_200_Italic: {
    fontFamily: "Josefin Sans",
    weight: 200,
    italic: true,
  },
  JosefinSans_600_Italic: {
    fontFamily: "Josefin Sans",
    weight: 600,
    italic: true,
  },
  JosefinSans_400: {
    fontFamily: "Josefin Sans",
    weight: 400,
    italic: false,
  },
  JosefinSans_400_Italic: {
    fontFamily: "Josefin Sans",
    weight: 400,
    italic: true,
  },
  JosefinSans_200: {
    fontFamily: "Josefin Sans",
    weight: 200,
    italic: false,
  },
  JosefinSans_600: {
    fontFamily: "Josefin Sans",
    weight: 600,
    italic: false,
  },
  JosefinSans_700: {
    fontFamily: "Josefin Sans",
    weight: 700,
    italic: false,
  },
  JosefinSans_300: {
    fontFamily: "Josefin Sans",
    weight: 300,
    italic: false,
  },
  JosefinSans_300_Italic: {
    fontFamily: "Josefin Sans",
    weight: 300,
    italic: true,
  },
  JosefinSans_700_Italic: {
    fontFamily: "Josefin Sans",
    weight: 700,
    italic: true,
  },
  JosefinSans_500_Italic: {
    fontFamily: "Josefin Sans",
    weight: 500,
    italic: true,
  },

  // Martina Plantijn
  MartinaPlantijn_700: {
    fontFamily: "Martina Plantijn",
    weight: 700,
    italic: false,
  },

  // Merriweather
  Merriweather_700: {
    fontFamily: "Merriweather",
    weight: 700,
    italic: false,
  },
  Merriweather_400: {
    fontFamily: "Merriweather",
    weight: 400,
    italic: false,
  },
  Merriweather_700_Italic: {
    fontFamily: "Merriweather",
    weight: 700,
    italic: true,
  },
  Merriweather_300: {
    fontFamily: "Merriweather",
    weight: 300,
    italic: false,
  },
  Merriweather_900_Italic: {
    fontFamily: "Merriweather",
    weight: 900,
    italic: true,
  },
  Merriweather_900: {
    fontFamily: "Merriweather",
    weight: 900,
    italic: false,
  },
  Merriweather_400_Italic: {
    fontFamily: "Merriweather",
    weight: 400,
    italic: true,
  },
  Merriweather_300_Italic: {
    fontFamily: "Merriweather",
    weight: 300,
    italic: true,
  },

  // NaN Serf A Headline
  NaNSerfAHeadline_500: {
    fontFamily: "NaN Serf A Headline",
    weight: 500,
    italic: false,
  },

  // NaN Serf B Headline
  NaNSerfBHeadline_500: {
    fontFamily: "NaN Serf B Headline",
    weight: 500,
    italic: false,
  },

  // National 2
  National2_700_Italic: {
    fontFamily: "National 2",
    weight: 700,
    italic: true,
  },
  National2_800: {
    fontFamily: "National 2",
    weight: 800,
    italic: false,
  },
  National2_400_Italic: {
    fontFamily: "National 2",
    weight: 400,
    italic: true,
  },
  National2_900: {
    fontFamily: "National 2",
    weight: 900,
    italic: false,
  },
  National2_700: {
    fontFamily: "National 2",
    weight: 700,
    italic: false,
  },
  National2_400: {
    fontFamily: "National 2",
    weight: 400,
    italic: false,
  },

  // National 2 Narrow
  National2Narrow_400: {
    fontFamily: "National 2 Narrow",
    weight: 400,
    italic: false,
  },
  National2Narrow_400_Italic: {
    fontFamily: "National 2 Narrow",
    weight: 400,
    italic: true,
  },

  // Noto Sans
  NotoSans_400_Italic: {
    fontFamily: "Noto Sans",
    weight: 400,
    italic: true,
  },
  NotoSans_400: {
    fontFamily: "Noto Sans",
    weight: 400,
    italic: false,
  },
  NotoSans_700: {
    fontFamily: "Noto Sans",
    weight: 700,
    italic: false,
  },
  NotoSans_900_Italic: {
    fontFamily: "Noto Sans",
    weight: 900,
    italic: true,
  },
  NotoSans_500: {
    fontFamily: "Noto Sans",
    weight: 500,
    italic: false,
  },
  NotoSans_800_Italic: {
    fontFamily: "Noto Sans",
    weight: 800,
    italic: true,
  },
  NotoSans_900: {
    fontFamily: "Noto Sans",
    weight: 900,
    italic: false,
  },
  NotoSans_100_Italic: {
    fontFamily: "Noto Sans",
    weight: 100,
    italic: true,
  },
  NotoSans_100: {
    fontFamily: "Noto Sans",
    weight: 100,
    italic: false,
  },
  NotoSans_200_Italic: {
    fontFamily: "Noto Sans",
    weight: 200,
    italic: true,
  },
  NotoSans_600_Italic: {
    fontFamily: "Noto Sans",
    weight: 600,
    italic: true,
  },
  NotoSans_800: {
    fontFamily: "Noto Sans",
    weight: 800,
    italic: false,
  },
  NotoSans_700_Italic: {
    fontFamily: "Noto Sans",
    weight: 700,
    italic: true,
  },
  NotoSans_300_Italic: {
    fontFamily: "Noto Sans",
    weight: 300,
    italic: true,
  },
  NotoSans_300: {
    fontFamily: "Noto Sans",
    weight: 300,
    italic: false,
  },
  NotoSans_600: {
    fontFamily: "Noto Sans",
    weight: 600,
    italic: false,
  },
  NotoSans_500_Italic: {
    fontFamily: "Noto Sans",
    weight: 500,
    italic: true,
  },
  NotoSans_200: {
    fontFamily: "Noto Sans",
    weight: 200,
    italic: false,
  },

  // Noto Sans Ethiopic
  NotoSansEthiopic_600: {
    fontFamily: "Noto Sans Ethiopic",
    weight: 600,
    italic: false,
  },
  NotoSansEthiopic_500: {
    fontFamily: "Noto Sans Ethiopic",
    weight: 500,
    italic: false,
  },
  NotoSansEthiopic_300: {
    fontFamily: "Noto Sans Ethiopic",
    weight: 300,
    italic: false,
  },
  NotoSansEthiopic_700: {
    fontFamily: "Noto Sans Ethiopic",
    weight: 700,
    italic: false,
  },
  NotoSansEthiopic_200: {
    fontFamily: "Noto Sans Ethiopic",
    weight: 200,
    italic: false,
  },
  NotoSansEthiopic_800: {
    fontFamily: "Noto Sans Ethiopic",
    weight: 800,
    italic: false,
  },
  NotoSansEthiopic_400: {
    fontFamily: "Noto Sans Ethiopic",
    weight: 400,
    italic: false,
  },
  NotoSansEthiopic_900: {
    fontFamily: "Noto Sans Ethiopic",
    weight: 900,
    italic: false,
  },

  // Poppins
  Poppins_300: {
    fontFamily: "Poppins",
    weight: 300,
    italic: false,
  },
  Poppins_600: {
    fontFamily: "Poppins",
    weight: 600,
    italic: false,
  },
  Poppins_500: {
    fontFamily: "Poppins",
    weight: 500,
    italic: false,
  },
  Poppins_500_Italic: {
    fontFamily: "Poppins",
    weight: 500,
    italic: true,
  },
  Poppins_200_Italic: {
    fontFamily: "Poppins",
    weight: 200,
    italic: true,
  },
  Poppins_400: {
    fontFamily: "Poppins",
    weight: 400,
    italic: false,
  },
  Poppins_300_Italic: {
    fontFamily: "Poppins",
    weight: 300,
    italic: true,
  },
  Poppins_700_Italic: {
    fontFamily: "Poppins",
    weight: 700,
    italic: true,
  },
  Poppins_200: {
    fontFamily: "Poppins",
    weight: 200,
    italic: false,
  },
  Poppins_800: {
    fontFamily: "Poppins",
    weight: 800,
    italic: false,
  },
  Poppins_800_Italic: {
    fontFamily: "Poppins",
    weight: 800,
    italic: true,
  },
  Poppins_700: {
    fontFamily: "Poppins",
    weight: 700,
    italic: false,
  },
  Poppins_900_Italic: {
    fontFamily: "Poppins",
    weight: 900,
    italic: true,
  },
  Poppins_600_Italic: {
    fontFamily: "Poppins",
    weight: 600,
    italic: true,
  },
  Poppins_400_Italic: {
    fontFamily: "Poppins",
    weight: 400,
    italic: true,
  },
  Poppins_900: {
    fontFamily: "Poppins",
    weight: 900,
    italic: false,
  },

  // Pragati Narrow
  PragatiNarrow_700: {
    fontFamily: "Pragati Narrow",
    weight: 700,
    italic: false,
  },
  PragatiNarrow_400: {
    fontFamily: "Pragati Narrow",
    weight: 400,
    italic: false,
  },

  // Roboto
  Roboto_500: {
    fontFamily: "Roboto",
    weight: 500,
    italic: false,
  },
  Roboto_300: {
    fontFamily: "Roboto",
    weight: 300,
    italic: false,
  },
  Roboto_200: {
    fontFamily: "Roboto",
    weight: 200,
    italic: false,
  },
  Roboto_400: {
    fontFamily: "Roboto",
    weight: 400,
    italic: false,
  },
  Roboto_500_Italic: {
    fontFamily: "Roboto",
    weight: 500,
    italic: true,
  },
  Roboto_900: {
    fontFamily: "Roboto",
    weight: 900,
    italic: false,
  },
  Roboto_400_Italic: {
    fontFamily: "Roboto",
    weight: 400,
    italic: true,
  },
  Roboto_300_Italic: {
    fontFamily: "Roboto",
    weight: 300,
    italic: true,
  },
  Roboto_900_Italic: {
    fontFamily: "Roboto",
    weight: 900,
    italic: true,
  },
  Roboto_700: {
    fontFamily: "Roboto",
    weight: 700,
    italic: false,
  },
  Roboto_200_Italic: {
    fontFamily: "Roboto",
    weight: 200,
    italic: true,
  },
  Roboto_700_Italic: {
    fontFamily: "Roboto",
    weight: 700,
    italic: true,
  },

  // Roboto Condensed
  RobotoCondensed_700_Italic: {
    fontFamily: "Roboto Condensed",
    weight: 700,
    italic: true,
  },
  RobotoCondensed_300: {
    fontFamily: "Roboto Condensed",
    weight: 300,
    italic: false,
  },
  RobotoCondensed_300_Italic: {
    fontFamily: "Roboto Condensed",
    weight: 300,
    italic: true,
  },
  RobotoCondensed_400: {
    fontFamily: "Roboto Condensed",
    weight: 400,
    italic: false,
  },
  RobotoCondensed_400_Italic: {
    fontFamily: "Roboto Condensed",
    weight: 400,
    italic: true,
  },
  RobotoCondensed_700: {
    fontFamily: "Roboto Condensed",
    weight: 700,
    italic: false,
  },

  // Roboto Mono
  RobotoMono_500: {
    fontFamily: "Roboto Mono",
    weight: 500,
    italic: false,
  },
  RobotoMono_600: {
    fontFamily: "Roboto Mono",
    weight: 600,
    italic: false,
  },
  RobotoMono_700: {
    fontFamily: "Roboto Mono",
    weight: 700,
    italic: false,
  },
  RobotoMono_600_Italic: {
    fontFamily: "Roboto Mono",
    weight: 600,
    italic: true,
  },
  RobotoMono_400_Italic: {
    fontFamily: "Roboto Mono",
    weight: 400,
    italic: true,
  },
  RobotoMono_500_Italic: {
    fontFamily: "Roboto Mono",
    weight: 500,
    italic: true,
  },
  RobotoMono_200: {
    fontFamily: "Roboto Mono",
    weight: 200,
    italic: false,
  },
  RobotoMono_200_Italic: {
    fontFamily: "Roboto Mono",
    weight: 200,
    italic: true,
  },
  RobotoMono_400: {
    fontFamily: "Roboto Mono",
    weight: 400,
    italic: false,
  },
  RobotoMono_300: {
    fontFamily: "Roboto Mono",
    weight: 300,
    italic: false,
  },
  RobotoMono_300_Italic: {
    fontFamily: "Roboto Mono",
    weight: 300,
    italic: true,
  },
  RobotoMono_700_Italic: {
    fontFamily: "Roboto Mono",
    weight: 700,
    italic: true,
  },

  // Sarabun
  Sarabun_300: {
    fontFamily: "Sarabun",
    weight: 300,
    italic: false,
  },
  Sarabun_600_Italic: {
    fontFamily: "Sarabun",
    weight: 600,
    italic: true,
  },
  Sarabun_400_Italic: {
    fontFamily: "Sarabun",
    weight: 400,
    italic: true,
  },
  Sarabun_300_Italic: {
    fontFamily: "Sarabun",
    weight: 300,
    italic: true,
  },
  Sarabun_800_Italic: {
    fontFamily: "Sarabun",
    weight: 800,
    italic: true,
  },
  Sarabun_800: {
    fontFamily: "Sarabun",
    weight: 800,
    italic: false,
  },
  Sarabun_200: {
    fontFamily: "Sarabun",
    weight: 200,
    italic: false,
  },
  Sarabun_200_Italic: {
    fontFamily: "Sarabun",
    weight: 200,
    italic: true,
  },
  Sarabun_700_Italic: {
    fontFamily: "Sarabun",
    weight: 700,
    italic: true,
  },
  Sarabun_500: {
    fontFamily: "Sarabun",
    weight: 500,
    italic: false,
  },
  Sarabun_400: {
    fontFamily: "Sarabun",
    weight: 400,
    italic: false,
  },
  Sarabun_700: {
    fontFamily: "Sarabun",
    weight: 700,
    italic: false,
  },
  Sarabun_600: {
    fontFamily: "Sarabun",
    weight: 600,
    italic: false,
  },
  Sarabun_500_Italic: {
    fontFamily: "Sarabun",
    weight: 500,
    italic: true,
  },

  // Source Sans 3
  SourceSans3_300: {
    fontFamily: "Source Sans 3",
    weight: 300,
    italic: false,
  },
  SourceSans3_500_Italic: {
    fontFamily: "Source Sans 3",
    weight: 500,
    italic: true,
  },
  SourceSans3_700: {
    fontFamily: "Source Sans 3",
    weight: 700,
    italic: false,
  },
  SourceSans3_200_Italic: {
    fontFamily: "Source Sans 3",
    weight: 200,
    italic: true,
  },
  SourceSans3_800: {
    fontFamily: "Source Sans 3",
    weight: 800,
    italic: false,
  },
  SourceSans3_900_Italic: {
    fontFamily: "Source Sans 3",
    weight: 900,
    italic: true,
  },
  SourceSans3_900: {
    fontFamily: "Source Sans 3",
    weight: 900,
    italic: false,
  },
  SourceSans3_400: {
    fontFamily: "Source Sans 3",
    weight: 400,
    italic: false,
  },
  SourceSans3_600_Italic: {
    fontFamily: "Source Sans 3",
    weight: 600,
    italic: true,
  },
  SourceSans3_600: {
    fontFamily: "Source Sans 3",
    weight: 600,
    italic: false,
  },
  SourceSans3_800_Italic: {
    fontFamily: "Source Sans 3",
    weight: 800,
    italic: true,
  },
  SourceSans3_300_Italic: {
    fontFamily: "Source Sans 3",
    weight: 300,
    italic: true,
  },
  SourceSans3_400_Italic: {
    fontFamily: "Source Sans 3",
    weight: 400,
    italic: true,
  },
  SourceSans3_500: {
    fontFamily: "Source Sans 3",
    weight: 500,
    italic: false,
  },
  SourceSans3_700_Italic: {
    fontFamily: "Source Sans 3",
    weight: 700,
    italic: true,
  },
  SourceSans3_200: {
    fontFamily: "Source Sans 3",
    weight: 200,
    italic: false,
  },

  // Source Serif 4
  SourceSerif4_600_Italic: {
    fontFamily: "Source Serif 4",
    weight: 600,
    italic: true,
  },
  SourceSerif4_700: {
    fontFamily: "Source Serif 4",
    weight: 700,
    italic: false,
  },
  SourceSerif4_800: {
    fontFamily: "Source Serif 4",
    weight: 800,
    italic: false,
  },
  SourceSerif4_300_Italic: {
    fontFamily: "Source Serif 4",
    weight: 300,
    italic: true,
  },
  SourceSerif4_900: {
    fontFamily: "Source Serif 4",
    weight: 900,
    italic: false,
  },
  SourceSerif4_700_Italic: {
    fontFamily: "Source Serif 4",
    weight: 700,
    italic: true,
  },
  SourceSerif4_500_Italic: {
    fontFamily: "Source Serif 4",
    weight: 500,
    italic: true,
  },
  SourceSerif4_600: {
    fontFamily: "Source Serif 4",
    weight: 600,
    italic: false,
  },
  SourceSerif4_200: {
    fontFamily: "Source Serif 4",
    weight: 200,
    italic: false,
  },
  SourceSerif4_500: {
    fontFamily: "Source Serif 4",
    weight: 500,
    italic: false,
  },
  SourceSerif4_200_Italic: {
    fontFamily: "Source Serif 4",
    weight: 200,
    italic: true,
  },
  SourceSerif4_400_Italic: {
    fontFamily: "Source Serif 4",
    weight: 400,
    italic: true,
  },
  SourceSerif4_900_Italic: {
    fontFamily: "Source Serif 4",
    weight: 900,
    italic: true,
  },
  SourceSerif4_300: {
    fontFamily: "Source Serif 4",
    weight: 300,
    italic: false,
  },
  SourceSerif4_400: {
    fontFamily: "Source Serif 4",
    weight: 400,
    italic: false,
  },
  SourceSerif4_800_Italic: {
    fontFamily: "Source Serif 4",
    weight: 800,
    italic: true,
  },

  // Söhne
  "Söhne_400_Italic": {
    fontFamily: "Söhne",
    weight: 400,
    italic: true,
  },
  "Söhne_300_Italic": {
    fontFamily: "Söhne",
    weight: 300,
    italic: true,
  },
  "Söhne_700": {
    fontFamily: "Söhne",
    weight: 700,
    italic: false,
  },
  "Söhne_500": {
    fontFamily: "Söhne",
    weight: 500,
    italic: false,
  },
  "Söhne_300": {
    fontFamily: "Söhne",
    weight: 300,
    italic: false,
  },
  "Söhne_400": {
    fontFamily: "Söhne",
    weight: 400,
    italic: false,
  },
  "Söhne_700_Italic": {
    fontFamily: "Söhne",
    weight: 700,
    italic: true,
  },
  "Söhne_500_Italic": {
    fontFamily: "Söhne",
    weight: 500,
    italic: true,
  },

  // Tiempos Headline
  TiemposHeadline_500_Italic: {
    fontFamily: "Tiempos Headline",
    weight: 500,
    italic: true,
  },
  TiemposHeadline_600: {
    fontFamily: "Tiempos Headline",
    weight: 600,
    italic: false,
  },
  TiemposHeadline_700: {
    fontFamily: "Tiempos Headline",
    weight: 700,
    italic: false,
  },
  TiemposHeadline_400: {
    fontFamily: "Tiempos Headline",
    weight: 400,
    italic: false,
  },
  TiemposHeadline_500: {
    fontFamily: "Tiempos Headline",
    weight: 500,
    italic: false,
  },
  TiemposHeadline_900: {
    fontFamily: "Tiempos Headline",
    weight: 900,
    italic: false,
  },
  TiemposHeadline_900_Italic: {
    fontFamily: "Tiempos Headline",
    weight: 900,
    italic: true,
  },
  TiemposHeadline_400_Italic: {
    fontFamily: "Tiempos Headline",
    weight: 400,
    italic: true,
  },
  TiemposHeadline_600_Italic: {
    fontFamily: "Tiempos Headline",
    weight: 600,
    italic: true,
  },
  TiemposHeadline_300: {
    fontFamily: "Tiempos Headline",
    weight: 300,
    italic: false,
  },
  TiemposHeadline_700_Italic: {
    fontFamily: "Tiempos Headline",
    weight: 700,
    italic: true,
  },
  TiemposHeadline_300_Italic: {
    fontFamily: "Tiempos Headline",
    weight: 300,
    italic: true,
  },

  // Tiempos Text
  TiemposText_400_Italic: {
    fontFamily: "Tiempos Text",
    weight: 400,
    italic: true,
  },
  TiemposText_500_Italic: {
    fontFamily: "Tiempos Text",
    weight: 500,
    italic: true,
  },
  TiemposText_600_Italic: {
    fontFamily: "Tiempos Text",
    weight: 600,
    italic: true,
  },
  TiemposText_700: {
    fontFamily: "Tiempos Text",
    weight: 700,
    italic: false,
  },
  TiemposText_700_Italic: {
    fontFamily: "Tiempos Text",
    weight: 700,
    italic: true,
  },
  TiemposText_600: {
    fontFamily: "Tiempos Text",
    weight: 600,
    italic: false,
  },
  TiemposText_500: {
    fontFamily: "Tiempos Text",
    weight: 500,
    italic: false,
  },
  TiemposText_400: {
    fontFamily: "Tiempos Text",
    weight: 400,
    italic: false,
  },
};
