# Call sheet builder — what it pulls in

Built automatically from hub data; the producer reviews, then sends. Re-issued as a new version if anything changes.

| Section | What's on it | Pulled from |
| --- | --- | --- |
| Header | Project, client, shoot day X of Y, date, version number | Project + Shoot Day |
| Header | Key times: crew call, client call, first shot, lunch, wrap | Shoot Day schedule |
| Location | Golf club name, address, map with pin, directions link, what3words / gate | Locations + Google Maps |
| Location | Parking, unit base, where to report, clubhouse contact | Locations |
| Location | Club rules: dress code, buggy use, greens, pace of play, members on course | Deck → Club rules |
| Weather | Forecast: conditions, temperature, wind, rain chance; sunrise, sunset, golden hour; backup date | Weather API |
| People | Crew: name, role, phone, call time (no rates) | Crew Bookings |
| People | Client attendees and on-site contact | Contacts |
| People | Talent / interviewees with times | Deck → Talent |
| Schedule | Running order: hole-by-hole / scene-by-scene with times and shots | Deck → Running order + Shot list |
| Kit | Camera, lenses, drone, sound, grip; who brings what | Kit bookings |
| Safety | Nearest A&E, first aider, ball-strike risk, drone permissions & no-fly notes, RAMS link | Risk assessment |
| Logistics | Catering, toilets, power, wifi, nearest fuel | Locations / producer |
| Footer | Deliverables being captured today; Frame.io upload instructions | Deliverables |
