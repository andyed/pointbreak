"""One name and one number per break, for every figure and the essay prose.

The data files key breaks by their OpenStreetMap node names (`Sewer Peak`,
`38th`, `Shark's Cove`, `Private's`). Readers meet one name each, the one the
essay uses, numbered from the corner down the point.
"""
BREAKS = [
    # (data name, preset key, name shown)
    ("Sewer Peak",   "sewers",     "Sewers"),
    ("First Peak",   "firstpeak",  "First Peak"),
    ("Second Peak",  "secondpeak", "Second Peak"),
    ("38th",         "jacks",      "Jack's"),
    ("The Hook",     "thehook",    "The Hook"),
    ("Shark's Cove", "sharks",     "Sharks"),
    ("Private's",    "privates",   "Privates"),
]
DISPLAY = {geo: shown for geo, _, shown in BREAKS}
NUMBER = {geo: i + 1 for i, (geo, _, _) in enumerate(BREAKS)}
BY_PRESET = {key: (i + 1, shown) for i, (_, key, shown) in enumerate(BREAKS)}
