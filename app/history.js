// Historical sky bookmarks. Dates use the Julian calendar; y is astronomical (0 = 1 BC, -4 = 5 BC); h is local solar time.
globalThis.HISTORY = (() => {
  const P = { beth: ['Bethlehem', 31.70, 35.21], jeru: ['Jerusalem', 31.78, 35.23], chang: ["Chang'an, China", 34.31, 108.86], luo: ['Luoyang, China', 34.73, 112.62] };
  const list = [
    { group: 'Around the birth', title: 'Jupiter meets Saturn', p: 'beth', at: [-6, 9, 30, 21], look: ['jup', 'sat'], fov: 30,
      note: 'The two planets drew close three times in 7 BC, about 1° apart in Pisces. Kepler was among those who linked this to the birth. They stayed two separate points of light.' },
    { group: 'Around the birth', title: 'The Moon passes Jupiter', p: 'beth', at: [-5, 4, 17, 12.5], look: ['jup', 'moon'], fov: 12,
      note: 'A royal sign to astrologers of the time, some scholars argue: Jupiter hidden by the Moon in Aries. It happened in daylight beside the Sun, so nobody could have seen it. They would have had to calculate it.' },
    { group: 'Around the birth', title: "China's broom star", p: 'chang', at: [-4, 3, 25, 4.5], look: ['guest'], fov: 60, guest: { name: 'Broom star', ra: 305.25, dec: -14.78, tail: 1 },
      note: 'The Book of Han: in the second month, "a broom star emerged at Qianniu for over 70 days." That is a comet in what we call Capricornus, seen in spring of 5 BC. The record gives no exact path, so the comet is drawn at the star group it names, on a sample morning.' },
    { group: 'Around the birth', title: "Herod's eclipse", p: 'jeru', at: [-3, 3, 13, 3], look: ['moon'], fov: 9,
      note: 'Josephus wrote that the Moon was eclipsed shortly before King Herod died. This partial eclipse is the usual match, which is why many place the birth before 4 BC.' },
    { group: 'Around the birth', title: "China's star at Hegu", p: 'chang', at: [-3, 4, 24, 4], look: ['guest'], fov: 60, guest: { name: 'Bushy star', ra: 297.70, dec: 8.87, tail: 0 },
      note: 'The Book of Han, day Ji-You of the third month: "there was a bushy star at Hegu," the star group around Altair. It was probably a comet without a clear tail, or possibly a nova. It is drawn beside Altair because no exact position was recorded.' },
    { group: 'Around the birth', title: 'Venus and Jupiter merge', p: 'beth', at: [-1, 6, 17, 20.3], look: ['jup', 'ven'], fov: 40,
      note: 'The two brightest planets came so close that they looked like a single brilliant star in the west after sunset. It is a striking sight, but it only fits if Herod died later than most historians think.' },
    { group: 'Around the crucifixion and resurrection', title: 'Passover Moon, AD 30', p: 'jeru', at: [30, 4, 7, 20.5], look: ['moon'], fov: 60,
      note: 'Friday 7 April AD 30 is one of the two dates most scholars favor for the crucifixion. This is the Passover full Moon that evening.' },
    { group: 'Around the crucifixion and resurrection', title: "China's eclipse, AD 31", p: 'luo', at: [31, 5, 10, 8.8], look: ['sun'], fov: 5,
      note: 'The Book of the Later Han records a solar eclipse on day Gui-Hai, and Emperor Guangwu then pardoned the empire, saying the people\'s faults "rest on me, the one man." Some tie this to the crucifixion. The eclipse was real, but it came at a new Moon, and Passover is at a full Moon, so the two cannot be the same day. The emperor was speaking of himself.' },
    { group: 'Around the crucifixion and resurrection', title: 'Eclipsed Moon, AD 33', p: 'jeru', at: [33, 4, 3, 18.4], look: ['moon'], fov: 9,
      note: 'Friday 3 April AD 33 is the other favored date. The Moon rose over Jerusalem that evening while still leaving Earth\'s shadow. Some connect it to Peter\'s words about the Moon turning to blood. How much an onlooker would have noticed is debated.' },
    { group: 'Around the crucifixion and resurrection', title: 'Sunday dawn, AD 33', p: 'jeru', at: [33, 4, 5, 5], look: ['sun'], fov: 80, lift: 22,
      note: 'The eastern sky before sunrise on Sunday 5 April AD 33, the resurrection morning if the crucifixion was that Friday. No special sky event is recorded for it, in Judea or in the Chinese records checked for this app.' }
  ];
  return { places: P, list };
})();
