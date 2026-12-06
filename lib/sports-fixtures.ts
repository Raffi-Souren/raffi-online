/**
 * Real ESPN responses, trimmed to the fields lib/sports.ts reads, saved on
 * December 6, 2026. Nothing was live then, so the tests make live games from
 * these by giving a saved game ESPN's in-progress status.
 */
/* eslint-disable */

export const KNICKS_SCHEDULE = {
 "team": {
  "id": "18",
  "abbreviation": "NY",
  "displayName": "New York Knicks",
  "location": "New York",
  "recordSummary": "12-10",
  "seasonSummary": "2026-27",
  "standingSummary": "3rd in Atlantic Division"
 },
 "season": {
  "year": 2027,
  "type": 2,
  "name": "Regular Season",
  "displayName": "2026-27",
  "half": 1
 },
 "requestedSeason": {
  "year": 2027,
  "type": 2,
  "name": "Regular Season",
  "displayName": "2026-27"
 },
 "events": [
  {
   "id": "401910071",
   "date": "2026-12-02T01:00Z",
   "name": "New York Knicks at Chicago Bulls",
   "shortName": "NY @ CHI",
   "seasonType": {
    "name": "Regular Season",
    "abbreviation": "reg"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "0.0",
      "period": 4,
      "type": {
       "name": "STATUS_FINAL",
       "state": "post",
       "completed": true,
       "detail": "Final",
       "shortDetail": "Final"
      }
     },
     "competitors": [
      {
       "id": "4",
       "homeAway": "home",
       "winner": true,
       "team": {
        "id": "4",
        "abbreviation": "CHI",
        "displayName": "Chicago Bulls",
        "shortDisplayName": "Bulls",
        "location": "Chicago"
       },
       "score": {
        "value": 123.0,
        "displayValue": "123"
       }
      },
      {
       "id": "18",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "18",
        "abbreviation": "NY",
        "displayName": "New York Knicks",
        "shortDisplayName": "Knicks",
        "location": "New York"
       },
       "score": {
        "value": 117.0,
        "displayValue": "117"
       }
      }
     ],
     "venue": {
      "fullName": "United Center"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "NBC"
       }
      }
     ]
    }
   ]
  },
  {
   "id": "401910080",
   "date": "2026-12-03T01:00Z",
   "name": "New York Knicks at Milwaukee Bucks",
   "shortName": "NY @ MIL",
   "seasonType": {
    "name": "Regular Season",
    "abbreviation": "reg"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "12:00",
      "period": 4,
      "type": {
       "name": "STATUS_FINAL",
       "state": "post",
       "completed": true,
       "detail": "Final",
       "shortDetail": "Final"
      }
     },
     "competitors": [
      {
       "id": "15",
       "homeAway": "home",
       "winner": true,
       "team": {
        "id": "15",
        "abbreviation": "MIL",
        "displayName": "Milwaukee Bucks",
        "shortDisplayName": "Bucks",
        "location": "Milwaukee"
       },
       "score": {
        "value": 114.0,
        "displayValue": "114"
       }
      },
      {
       "id": "18",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "18",
        "abbreviation": "NY",
        "displayName": "New York Knicks",
        "shortDisplayName": "Knicks",
        "location": "New York"
       },
       "score": {
        "value": 103.0,
        "displayValue": "103"
       }
      }
     ],
     "venue": {
      "fullName": "Fiserv Forum"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "MyMi"
       }
      }
     ]
    }
   ]
  },
  {
   "id": "401937099",
   "date": "2026-12-06T23:00Z",
   "name": "Washington Wizards at New York Knicks",
   "shortName": "WSH @ NY",
   "seasonType": {
    "name": "Regular Season",
    "abbreviation": "reg"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "0.0",
      "period": 0,
      "type": {
       "name": "STATUS_SCHEDULED",
       "state": "pre",
       "completed": false,
       "detail": "Sun, December 6th at 6:00 PM EST",
       "shortDetail": "12/6 - 6:00 PM EST"
      }
     },
     "competitors": [
      {
       "id": "18",
       "homeAway": "home",
       "team": {
        "id": "18",
        "abbreviation": "NY",
        "displayName": "New York Knicks",
        "shortDisplayName": "Knicks",
        "location": "New York"
       }
      },
      {
       "id": "27",
       "homeAway": "away",
       "team": {
        "id": "27",
        "abbreviation": "WSH",
        "displayName": "Washington Wizards",
        "shortDisplayName": "Wizards",
        "location": "Washington"
       }
      }
     ],
     "venue": {
      "fullName": "Madison Square Garden"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "MNMT"
       }
      }
     ]
    }
   ]
  }
 ]
}

export const KNICKS_TEAM = {
 "team": {
  "id": "18",
  "displayName": "New York Knicks",
  "shortDisplayName": "Knicks",
  "abbreviation": "NY",
  "color": "1d428a",
  "alternateColor": "f58426",
  "standingSummary": "3rd in Atlantic Division",
  "record": {
   "items": [
    {
     "summary": "12-10",
     "type": "total"
    }
   ]
  },
  "nextEvent": [
   {
    "id": "401937099",
    "date": "2026-12-06T23:00Z",
    "name": "Washington Wizards at New York Knicks",
    "shortName": "WSH @ NY",
    "seasonType": {
     "name": "Regular Season",
     "abbreviation": "reg"
    },
    "competitions": [
     {
      "status": {
       "displayClock": "0.0",
       "period": 0,
       "type": {
        "name": "STATUS_SCHEDULED",
        "state": "pre",
        "completed": false,
        "detail": "Sun, December 6th at 6:00 PM EST",
        "shortDetail": "12/6 - 6:00 PM EST"
       }
      },
      "competitors": [
       {
        "id": "18",
        "homeAway": "home",
        "team": {
         "id": "18",
         "abbreviation": "NY",
         "displayName": "New York Knicks",
         "shortDisplayName": "Knicks",
         "location": "New York"
        }
       },
       {
        "id": "27",
        "homeAway": "away",
        "team": {
         "id": "27",
         "abbreviation": "WSH",
         "displayName": "Washington Wizards",
         "shortDisplayName": "Wizards",
         "location": "Washington"
        }
       }
      ],
      "venue": {
       "fullName": "Madison Square Garden"
      },
      "broadcasts": [
       {
        "media": {
         "shortName": "MNMT"
        }
       }
      ]
     }
    ]
   }
  ]
 }
}

export const METS_SCHEDULE_NEXT_SEASON = {
 "team": {
  "id": "21",
  "abbreviation": "NYM",
  "displayName": "New York Mets",
  "location": "New York",
  "recordSummary": "74-88",
  "seasonSummary": "2026",
  "standingSummary": "5th in NL East"
 },
 "season": {
  "year": 2026,
  "type": 4,
  "name": "Off Season",
  "displayName": "2026",
  "half": 1
 },
 "requestedSeason": {
  "year": 2027,
  "type": 2,
  "name": "Regular Season",
  "displayName": "2027"
 },
 "events": [
  {
   "id": "401893775",
   "date": "2027-03-25T20:10Z",
   "name": "New York Mets at Miami Marlins",
   "shortName": "NYM @ MIA",
   "seasonType": {
    "name": "Regular Season",
    "abbreviation": "reg"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "0:00",
      "period": 1,
      "type": {
       "name": "STATUS_SCHEDULED",
       "state": "pre",
       "completed": false,
       "detail": "Scheduled",
       "shortDetail": "3/25 - 4:10 PM EDT"
      }
     },
     "competitors": [
      {
       "id": "28",
       "homeAway": "home",
       "team": {
        "id": "28",
        "abbreviation": "MIA",
        "displayName": "Miami Marlins",
        "shortDisplayName": "Marlins",
        "location": "Miami"
       }
      },
      {
       "id": "21",
       "homeAway": "away",
       "team": {
        "id": "21",
        "abbreviation": "NYM",
        "displayName": "New York Mets",
        "shortDisplayName": "Mets",
        "location": "New York"
       }
      }
     ],
     "venue": {
      "fullName": "loanDepot park"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "MLB.TV"
       }
      }
     ]
    }
   ]
  },
  {
   "id": "401893795",
   "date": "2027-03-27T20:10Z",
   "name": "New York Mets at Miami Marlins",
   "shortName": "NYM @ MIA",
   "seasonType": {
    "name": "Regular Season",
    "abbreviation": "reg"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "0:00",
      "period": 1,
      "type": {
       "name": "STATUS_SCHEDULED",
       "state": "pre",
       "completed": false,
       "detail": "Scheduled",
       "shortDetail": "3/27 - 4:10 PM EDT"
      }
     },
     "competitors": [
      {
       "id": "28",
       "homeAway": "home",
       "team": {
        "id": "28",
        "abbreviation": "MIA",
        "displayName": "Miami Marlins",
        "shortDisplayName": "Marlins",
        "location": "Miami"
       }
      },
      {
       "id": "21",
       "homeAway": "away",
       "team": {
        "id": "21",
        "abbreviation": "NYM",
        "displayName": "New York Mets",
        "shortDisplayName": "Mets",
        "location": "New York"
       }
      }
     ],
     "venue": {
      "fullName": "loanDepot park"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "MLB.TV"
       }
      }
     ]
    }
   ]
  }
 ]
}

export const METS_SCHEDULE_LAST_SEASON = {
 "team": {
  "id": "21",
  "abbreviation": "NYM",
  "displayName": "New York Mets",
  "location": "New York",
  "recordSummary": "74-88",
  "seasonSummary": "2026",
  "standingSummary": "5th in NL East"
 },
 "season": {
  "year": 2026,
  "type": 4,
  "name": "Off Season",
  "displayName": "2026",
  "half": 1
 },
 "requestedSeason": {
  "year": 2026,
  "type": 2,
  "name": "Regular Season",
  "displayName": "2026"
 },
 "events": [
  {
   "id": "401817091",
   "date": "2026-09-26T16:35Z",
   "name": "New York Mets at Washington Nationals",
   "shortName": "NYM @ WSH",
   "seasonType": {
    "name": "Regular Season",
    "abbreviation": "reg"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "0:00",
      "period": 9,
      "type": {
       "name": "STATUS_FINAL",
       "state": "post",
       "completed": true,
       "detail": "Final",
       "shortDetail": "Final"
      }
     },
     "competitors": [
      {
       "id": "20",
       "homeAway": "home",
       "winner": false,
       "team": {
        "id": "20",
        "abbreviation": "WSH",
        "displayName": "Washington Nationals",
        "shortDisplayName": "Nationals",
        "location": "Washington"
       },
       "score": {
        "value": 1.0,
        "displayValue": "1"
       }
      },
      {
       "id": "21",
       "homeAway": "away",
       "winner": true,
       "team": {
        "id": "21",
        "abbreviation": "NYM",
        "displayName": "New York Mets",
        "shortDisplayName": "Mets",
        "location": "New York"
       },
       "score": {
        "value": 7.0,
        "displayValue": "7"
       }
      }
     ],
     "venue": {
      "fullName": "Nationals Park"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "ESPN Unlmtd"
       }
      }
     ]
    }
   ]
  },
  {
   "id": "401817106",
   "date": "2026-09-27T17:05Z",
   "name": "New York Mets at Washington Nationals",
   "shortName": "NYM @ WSH",
   "seasonType": {
    "name": "Regular Season",
    "abbreviation": "reg"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "0:00",
      "period": 9,
      "type": {
       "name": "STATUS_FINAL",
       "state": "post",
       "completed": true,
       "detail": "Final",
       "shortDetail": "Final"
      }
     },
     "competitors": [
      {
       "id": "20",
       "homeAway": "home",
       "winner": true,
       "team": {
        "id": "20",
        "abbreviation": "WSH",
        "displayName": "Washington Nationals",
        "shortDisplayName": "Nationals",
        "location": "Washington"
       },
       "score": {
        "value": 6.0,
        "displayValue": "6"
       }
      },
      {
       "id": "21",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "21",
        "abbreviation": "NYM",
        "displayName": "New York Mets",
        "shortDisplayName": "Mets",
        "location": "New York"
       },
       "score": {
        "value": 4.0,
        "displayValue": "4"
       }
      }
     ],
     "venue": {
      "fullName": "Nationals Park"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "MLB.TV"
       }
      }
     ]
    }
   ]
  }
 ]
}

export const METS_TEAM = {
 "team": {
  "id": "21",
  "displayName": "New York Mets",
  "shortDisplayName": "Mets",
  "abbreviation": "NYM",
  "color": "002d72",
  "alternateColor": "ff5910",
  "nextEvent": [
   {
    "id": "401917888",
    "date": "2027-02-19T18:10Z",
    "name": "Miami Marlins at New York Mets",
    "shortName": "MIA @ NYM",
    "seasonType": {
     "name": "Spring Training",
     "abbreviation": "pre"
    },
    "competitions": [
     {
      "status": {
       "displayClock": null,
       "period": 1,
       "type": {
        "name": "STATUS_SCHEDULED",
        "state": "pre",
        "completed": false,
        "detail": "Fri, February 19th at 1:10 PM EST",
        "shortDetail": "2/19 - 1:10 PM EST"
       }
      },
      "competitors": [
       {
        "id": "21",
        "homeAway": "home",
        "team": {
         "id": "21",
         "abbreviation": "NYM",
         "displayName": "New York Mets",
         "shortDisplayName": "Mets",
         "location": "New York"
        }
       },
       {
        "id": "28",
        "homeAway": "away",
        "team": {
         "id": "28",
         "abbreviation": "MIA",
         "displayName": "Miami Marlins",
         "shortDisplayName": "Marlins",
         "location": "Miami"
        }
       }
      ],
      "venue": {
       "fullName": "Clover Park"
      }
     }
    ]
   }
  ]
 }
}

export const LIVERPOOL_RESULTS = {
 "team": {
  "id": "364",
  "abbreviation": "LIV",
  "displayName": "Liverpool",
  "location": "Liverpool",
  "recordSummary": "7-4-3",
  "seasonSummary": "2026-27",
  "standingSummary": "3rd in English Premier League"
 },
 "season": {
  "year": 2026,
  "type": 14308,
  "name": "2026-27 English Premier League",
  "displayName": "2026-27 English Premier League",
  "half": 1
 },
 "requestedSeason": {
  "year": 2026,
  "type": 14308,
  "name": "2026-27 English Premier League",
  "displayName": "2026-27 English Premier League"
 },
 "events": [
  {
   "id": "401879229",
   "date": "2026-11-29T12:00Z",
   "name": "Liverpool at Everton",
   "shortName": "LIV @ EVE",
   "seasonType": {
    "name": "2026-27 English Premier League",
    "abbreviation": "2026-27 English Premier League"
   },
   "league": {
    "name": "English Premier League",
    "abbreviation": "Premier League",
    "shortName": "Premier League",
    "slug": "eng.1"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "90'+4'",
      "period": 2,
      "type": {
       "name": "STATUS_FULL_TIME",
       "state": "post",
       "completed": true,
       "detail": "FT",
       "shortDetail": "FT"
      }
     },
     "competitors": [
      {
       "id": "368",
       "homeAway": "home",
       "winner": false,
       "team": {
        "id": "368",
        "abbreviation": "EVE",
        "displayName": "Everton",
        "shortDisplayName": "Everton",
        "location": "Everton"
       },
       "score": {
        "value": 1.0,
        "displayValue": "1"
       }
      },
      {
       "id": "364",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "364",
        "abbreviation": "LIV",
        "displayName": "Liverpool",
        "shortDisplayName": "Liverpool",
        "location": "Liverpool"
       },
       "score": {
        "value": 1.0,
        "displayValue": "1"
       }
      }
     ],
     "venue": {
      "fullName": "Hill Dickinson Stadium"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "USA Net"
       }
      }
     ]
    }
   ]
  },
  {
   "id": "401879219",
   "date": "2026-12-02T19:30Z",
   "name": "Sunderland at Liverpool",
   "shortName": "SUN @ LIV",
   "seasonType": {
    "name": "2026-27 English Premier League",
    "abbreviation": "2026-27 English Premier League"
   },
   "league": {
    "name": "English Premier League",
    "abbreviation": "Premier League",
    "shortName": "Premier League",
    "slug": "eng.1"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "90'+9'",
      "period": 2,
      "type": {
       "name": "STATUS_FULL_TIME",
       "state": "post",
       "completed": true,
       "detail": "FT",
       "shortDetail": "FT"
      }
     },
     "competitors": [
      {
       "id": "364",
       "homeAway": "home",
       "winner": true,
       "team": {
        "id": "364",
        "abbreviation": "LIV",
        "displayName": "Liverpool",
        "shortDisplayName": "Liverpool",
        "location": "Liverpool"
       },
       "score": {
        "value": 2.0,
        "displayValue": "2"
       }
      },
      {
       "id": "366",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "366",
        "abbreviation": "SUN",
        "displayName": "Sunderland",
        "shortDisplayName": "Sunderland",
        "location": "Sunderland"
       },
       "score": {
        "value": 1.0,
        "displayValue": "1"
       }
      }
     ],
     "venue": {
      "fullName": "Anfield"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "USA Net"
       }
      }
     ]
    }
   ]
  },
  {
   "id": "401879213",
   "date": "2026-12-05T12:30Z",
   "name": "Liverpool at Chelsea",
   "shortName": "LIV @ CHE",
   "seasonType": {
    "name": "2026-27 English Premier League",
    "abbreviation": "2026-27 English Premier League"
   },
   "league": {
    "name": "English Premier League",
    "abbreviation": "Premier League",
    "shortName": "Premier League",
    "slug": "eng.1"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "90'+6'",
      "period": 2,
      "type": {
       "name": "STATUS_FULL_TIME",
       "state": "post",
       "completed": true,
       "detail": "FT",
       "shortDetail": "FT"
      }
     },
     "competitors": [
      {
       "id": "363",
       "homeAway": "home",
       "winner": true,
       "team": {
        "id": "363",
        "abbreviation": "CHE",
        "displayName": "Chelsea",
        "shortDisplayName": "Chelsea",
        "location": "Chelsea"
       },
       "score": {
        "value": 3.0,
        "displayValue": "3"
       }
      },
      {
       "id": "364",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "364",
        "abbreviation": "LIV",
        "displayName": "Liverpool",
        "shortDisplayName": "Liverpool",
        "location": "Liverpool"
       },
       "score": {
        "value": 0.0,
        "displayValue": "0"
       }
      }
     ],
     "venue": {
      "fullName": "Stamford Bridge"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "Peacock"
       }
      }
     ]
    }
   ]
  }
 ]
}

export const LIVERPOOL_TEAM = {
 "team": {
  "id": "364",
  "displayName": "Liverpool",
  "shortDisplayName": "Liverpool",
  "abbreviation": "LIV",
  "color": "d11317",
  "alternateColor": "FFFFFF",
  "standingSummary": "3rd in English Premier League",
  "record": {
   "items": [
    {
     "summary": "7-4-3",
     "type": "total"
    }
   ]
  },
  "nextEvent": [
   {
    "id": "401915369",
    "date": "2026-12-09T20:00Z",
    "name": "FC Porto at Liverpool",
    "shortName": "FCP @ LIV",
    "seasonType": {
     "name": "League Phase",
     "abbreviation": "League Phase"
    },
    "league": {
     "name": "UEFA Champions League",
     "abbreviation": "UEFA Champions League",
     "shortName": "UEFA Champions League",
     "slug": "uefa.champions"
    },
    "competitions": [
     {
      "status": {
       "displayClock": "0'",
       "period": 0,
       "type": {
        "name": "STATUS_SCHEDULED",
        "state": "pre",
        "completed": false,
        "detail": "Wed, December 9th at 3:00 PM EST",
        "shortDetail": "12/9 - 3:00 PM EST"
       }
      },
      "competitors": [
       {
        "id": "364",
        "homeAway": "home",
        "winner": false,
        "team": {
         "id": "364",
         "abbreviation": "LIV",
         "displayName": "Liverpool",
         "shortDisplayName": "Liverpool",
         "location": "Liverpool"
        }
       },
       {
        "id": "437",
        "homeAway": "away",
        "winner": false,
        "team": {
         "id": "437",
         "abbreviation": "FCP",
         "displayName": "FC Porto",
         "shortDisplayName": "FC Porto",
         "location": "FC Porto"
        }
       }
      ],
      "venue": {
       "fullName": "Anfield"
      },
      "broadcasts": [
       {
        "media": {
         "shortName": "Paramount+"
        }
       }
      ]
     }
    ]
   }
  ]
 }
}

export const USA_RESULTS = {
 "team": {
  "id": "660",
  "abbreviation": "USA",
  "displayName": "United States",
  "location": "United States",
  "seasonSummary": "2026"
 },
 "season": {
  "year": 2026,
  "type": 14446,
  "name": "Semifinals",
  "displayName": "2026-27 Concacaf Nations League",
  "half": 1
 },
 "requestedSeason": {
  "year": 2026,
  "type": 14448,
  "name": "Quarterfinals",
  "displayName": "2026-27 Concacaf Nations League"
 },
 "events": [
  {
   "id": "735342",
   "date": "2025-06-29T23:00Z",
   "name": "Costa Rica at United States",
   "shortName": "CRC @ USA",
   "seasonType": {
    "name": "Quarterfinals",
    "abbreviation": "Quarterfinals"
   },
   "league": {
    "name": "Concacaf Gold Cup",
    "abbreviation": "Gold Cup",
    "shortName": "Gold Cup",
    "slug": "concacaf.gold"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "94'",
      "period": 5,
      "type": {
       "name": "STATUS_FINAL_PEN",
       "state": "post",
       "completed": true,
       "detail": "FT-Pens",
       "shortDetail": "FT-Pens"
      }
     },
     "competitors": [
      {
       "id": "660",
       "homeAway": "home",
       "winner": true,
       "team": {
        "id": "660",
        "abbreviation": "USA",
        "displayName": "United States",
        "shortDisplayName": "USA",
        "location": "United States"
       },
       "score": {
        "value": 2.0,
        "displayValue": "2",
        "shootoutScore": 4.0
       }
      },
      {
       "id": "214",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "214",
        "abbreviation": "CRC",
        "displayName": "Costa Rica",
        "shortDisplayName": "Costa Rica",
        "location": "Costa Rica"
       },
       "score": {
        "value": 2.0,
        "displayValue": "2",
        "shootoutScore": 3.0
       }
      }
     ],
     "venue": {
      "fullName": "U.S. Bank Stadium"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "Fox"
       }
      }
     ]
    }
   ]
  },
  {
   "id": "401929766",
   "date": "2026-11-18T00:00Z",
   "name": "Haiti at United States",
   "shortName": "HAI @ USA",
   "seasonType": {
    "name": "Quarterfinals",
    "abbreviation": "Quarterfinals"
   },
   "league": {
    "name": "Concacaf Nations League",
    "abbreviation": "Concacaf Nations League",
    "shortName": "Concacaf Nations League",
    "slug": "concacaf.nations.league"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "90'+1'",
      "period": 2,
      "type": {
       "name": "STATUS_FULL_TIME",
       "state": "post",
       "completed": true,
       "detail": "FT",
       "shortDetail": "FT"
      }
     },
     "competitors": [
      {
       "id": "660",
       "homeAway": "home",
       "winner": true,
       "team": {
        "id": "660",
        "abbreviation": "USA",
        "displayName": "United States",
        "shortDisplayName": "USA",
        "location": "United States"
       },
       "score": {
        "value": 2.0,
        "displayValue": "2"
       }
      },
      {
       "id": "2654",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "2654",
        "abbreviation": "HAI",
        "displayName": "Haiti",
        "shortDisplayName": "Haiti",
        "location": "Haiti"
       },
       "score": {
        "value": 0.0,
        "displayValue": "0"
       }
      }
     ],
     "venue": {
      "fullName": "TQL Stadium"
     },
     "broadcasts": [
      {
       "media": {
        "shortName": "TBS"
       }
      }
     ]
    }
   ]
  }
 ]
}

export const ARMENIA_RESULTS = {
 "team": {
  "id": "579",
  "abbreviation": "ARM",
  "displayName": "Armenia",
  "location": "Armenia",
  "seasonSummary": "2026"
 },
 "season": {
  "year": 2026,
  "type": 14104,
  "name": "Quarterfinals",
  "displayName": "2026-27 UEFA Nations League",
  "half": 1
 },
 "requestedSeason": {
  "year": 2026,
  "type": 14105,
  "name": "League Phase",
  "displayName": "2026-27 UEFA Nations League"
 },
 "events": [
  {
   "id": "401861146",
   "date": "2026-11-12T17:00Z",
   "name": "Cyprus at Armenia",
   "shortName": "CYP @ ARM",
   "seasonType": {
    "name": "League Phase",
    "abbreviation": "League Phase"
   },
   "league": {
    "name": "UEFA Nations League",
    "abbreviation": "UEFA Nations League",
    "shortName": "UEFA Nations League",
    "slug": "uefa.nations"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "90'+4'",
      "period": 2,
      "type": {
       "name": "STATUS_FULL_TIME",
       "state": "post",
       "completed": true,
       "detail": "FT",
       "shortDetail": "FT"
      }
     },
     "competitors": [
      {
       "id": "579",
       "homeAway": "home",
       "winner": false,
       "team": {
        "id": "579",
        "abbreviation": "ARM",
        "displayName": "Armenia",
        "shortDisplayName": "Armenia",
        "location": "Armenia"
       },
       "score": {
        "value": 1.0,
        "displayValue": "1"
       }
      },
      {
       "id": "445",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "445",
        "abbreviation": "CYP",
        "displayName": "Cyprus",
        "shortDisplayName": "Cyprus",
        "location": "Cyprus"
       },
       "score": {
        "value": 1.0,
        "displayValue": "1"
       }
      }
     ],
     "venue": {
      "fullName": "Vazgen Sargsyan Republican Stadium"
     }
    }
   ]
  },
  {
   "id": "401861171",
   "date": "2026-11-15T14:00Z",
   "name": "Armenia at Latvia",
   "shortName": "ARM @ LVA",
   "seasonType": {
    "name": "League Phase",
    "abbreviation": "League Phase"
   },
   "league": {
    "name": "UEFA Nations League",
    "abbreviation": "UEFA Nations League",
    "shortName": "UEFA Nations League",
    "slug": "uefa.nations"
   },
   "competitions": [
    {
     "status": {
      "displayClock": "90'+3'",
      "period": 2,
      "type": {
       "name": "STATUS_FULL_TIME",
       "state": "post",
       "completed": true,
       "detail": "FT",
       "shortDetail": "FT"
      }
     },
     "competitors": [
      {
       "id": "456",
       "homeAway": "home",
       "winner": false,
       "team": {
        "id": "456",
        "abbreviation": "LVA",
        "displayName": "Latvia",
        "shortDisplayName": "Latvia",
        "location": "Latvia"
       },
       "score": {
        "value": 0.0,
        "displayValue": "0"
       }
      },
      {
       "id": "579",
       "homeAway": "away",
       "winner": false,
       "team": {
        "id": "579",
        "abbreviation": "ARM",
        "displayName": "Armenia",
        "shortDisplayName": "Armenia",
        "location": "Armenia"
       },
       "score": {
        "value": 0.0,
        "displayValue": "0"
       }
      }
     ],
     "venue": {
      "fullName": "Skonto Stadions"
     }
    }
   ]
  }
 ]
}
