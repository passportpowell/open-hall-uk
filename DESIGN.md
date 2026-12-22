# Design notes

## Who visits

People booking a birthday party, a weekly class or a committee meeting. Many are on a phone. Some are older or disabled, or are booking for someone who is. They want to know three things: does it fit us, what will it cost, and can everyone get in.

## The idea

**Tell us who's coming and we'll put the chairs out.**

Every community hall has a stack of plastic chairs, and every event starts with someone setting them out. So the site does that job. Type "party for 60" and 60 chairs go round tables. Ask for step-free and one place becomes a wheelchair space. Ask for a kitchen and the tea urn appears.

It isn't only decoration. Chairs are how halls describe their size, so each result shows its own seats at one shared scale, with your group coloured in.

| Place | What the chairs do |
| --- | --- |
| Home | Follow what you type: how many, for what, and access |
| Results | One mark for each seat. Your group is orange and spare seats are pale |
| City page | The city's rooms side by side, smallest to biggest |
| Hall page | One chair for each seat. Say how many are coming and see what's left |
| Size not published | Chairs stay stacked, because we don't know |
| Step-free page | A space left at the end of the front row |
| Footer | Stacked away, with the notice every hall has on the wall |

Drawings never stand in for a real hall. The hall page says the room may be laid out differently.

## What the references taught us

Principles only. No layout, wording or asset was copied.

- **Hallshire**: a busy search panel over a map, then rows of matching cards. Cards hide the differences between halls, so our results keep size, access and price in fixed columns.
- **Landmark Trust, search and book**: filters in one line above the results leave the full width for comparing. It also puts "sleeps" and price first, before description.
- **Barbican**: one strong colour used with confidence makes a venue recognisable without a photo.
- **Southbank Centre, Royal Festival Hall**: a venue page should answer what and where before it tells a story.
- **Siteinspire and Land-book**: the sites that stand out have one idea shown large. The forgettable ones share a layout.
- **Recent**: posters and objects hold attention better than interface decoration.
- **Lapa Ninja**: useful for what to avoid. Dark page, glow, badge above the heading, three cards.

## Colour

Taken from the room: stage curtain, painted walls, lino and moulded chairs.

| Name | Value | Use |
| --- | --- | --- |
| Curtain | `#6d1229`, deep `#430b1a` | Stage, header, main buttons, cost panel |
| Wall | `#dcebe0` | Page headings and filters |
| Floor | `#c8dfce` | Anywhere chairs stand |
| Seat | `#ff7436`, rear `#dc4a17` | Chairs, the search button. Never small text |
| Ink | `#2b0d17`, muted `#62474f` | Text |
| Ask | `#7d3200` on `#ffe9dc` | Things to ask the hall |

Yes, no and not confirmed always have a different mark and words as well as a colour.

## Type

- **Hammersmith One** for headings. It comes from the same family of British lettering as Underground signs and old noticeboards.
- **Cabin** for everything else. It shares those roots and stays clear at small sizes.
- Hammersmith's figure 1 looks like a capital I, so figures in headings and prices use Cabin Bold.

Both are self-hosted under the SIL Open Font License 1.1, from the Fontsource packages. A page loads three Latin files, about 64 KB in all.

## Space and layout

- Content is capped at 70rem and text at 43rem. On wide screens the margins grow, not the lines.
- Sections share one vertical gap. Related things sit close, and a rule separates one hall from the next. No cards.
- Results have four columns on a desktop: size, name and questions, access, price. On a phone the name comes first, then size beside price and access.
- Controls are at least 44px high.

## Motion

One moment: the chairs are set down on the home page, once on arrival and again when the number changes. It uses position and opacity only. With reduced motion set, they are simply there.

## Artwork

All of it is drawn in code for this site, in `src/art/chairs.mjs`. One chair is described in metres and turned to sixteen directions. The same code draws the page when the site is built and updates it in the browser, so it works without JavaScript. The wheelchair mark is our own drawing of the familiar symbol. No photos, stock art or outside scripts.
