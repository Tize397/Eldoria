// Personen, Fundstücke und Uhren der Startwelt. Alle Geheimnisse stehen in dmNotes/secrets und bleiben
// in der Spieleransicht verborgen.
import type { Appearance, Clock, Handout, Npc } from './types';
import { defaultAppearance } from './equipment';
import { newClock, START_TIME } from './time';
import { uid } from './id';

const look = (race: string, o: Partial<Appearance>): Appearance => ({ ...defaultAppearance(race), ...o });

type N = Partial<Npc> & Pick<Npc, 'name' | 'description' | 'personality' | 'location' | 'relation'>;
const npc = (o: N): Npc => ({ id: uid(), knownInfo: '', secrets: '', status: 'lebendig', known: false, important: false, trust: 0, memories: [], ...o });

/** Vharoth ist kein Mensch: Sein Bild ist ein Drachenschädel im Fackelschein. */
const DRAGON_SKULL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="g" cx=".5" cy=".45"><stop offset="0" stop-color="#2f4a2c"/><stop offset="1" stop-color="#0c0a08"/></radialGradient><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6dcc0"/><stop offset="1" stop-color="#6f6248"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><g fill="url(#b)" stroke="#1c140c" stroke-width="1.4" stroke-linejoin="round"><path d="M36 30Q20 22 13 4Q28 12 43 22ZM64 30Q80 22 87 4Q72 12 57 22Z"/><path d="M30 40Q14 38 6 28Q20 29 33 33ZM70 40Q86 38 94 28Q80 29 67 33Z"/><path d="M50 16Q66 20 71 36Q73 46 66 52L63 72Q61 86 50 92Q39 86 37 72L34 52Q27 46 29 36Q34 20 50 16Z"/></g><g fill="#0c0805"><path d="M33 40Q41 36 46 46Q42 52 35 49ZM67 40Q59 36 54 46Q58 52 65 49Z"/><path d="M46 74l2 7l-4-3ZM54 74l-2 7l4-3Z"/></g><g fill="#8fd36a"><circle cx="40" cy="45" r="2.2"/><circle cx="60" cy="45" r="2.2"/></g><g fill="none" stroke="#1c140c" stroke-width="1" opacity=".7"><path d="M50 20L50 66M44 24Q46 40 45 60M56 24Q54 40 55 60M39 60l3 4M61 60l-3 4M58 28l5 6l-2 5"/></g><g fill="#efe6cf" stroke="#1c140c" stroke-width=".7"><path d="M37 70l-2 9l5-5ZM40 78l0 9l4-5ZM63 70l2 9l-5-5ZM60 78l0 9l-4-5Z"/></g></svg>')}`;

export function seedNpcs(): Npc[] {
  return [
    npc({ name: 'Marta Krugfeld', description: 'Rundliche Wirtin mit Mehl an den Händen und einem lauten Lachen.', personality: 'Herzlich, neugierig, kennt jeden Klatsch.', location: 'Dornhain – Goldener Krug', relation: 'freundlich', trust: 1, known: true, important: true,
      knownInfo: 'Hat die Lichter im Wald selbst gesehen: grünlich, in einer Reihe, immer kurz vor Morgengrauen.', secrets: 'Ihr verstorbener Mann war Schmuggler. Sie kennt den Gang im Keller und schämt sich dafür. Verrät ihn ab Vertrauen +2 oder wenn jemand in Gefahr ist.',
      look: look('Mensch', { hair: 'dutt', hairColor: '#8a5a2b', skin: '#e8b98f', expression: 'laecheln', shirtColor: '#8c7a5a', eyes: '#5a3a22' }) }),
    npc({ name: 'Bertolt Ährenfeld', description: 'Weißhaariger Dorfältester mit Gehstock.', personality: 'Besorgt, bedächtig, stur.', location: 'Dornhain', relation: 'freundlich', trust: 1, known: true, important: true,
      knownInfo: 'Hat die Gruppe gebeten, den Vorfällen nachzugehen.', secrets: 'Sein Ahne Odo Ährenfeld war einer der sieben Helden, die vor 300 Jahren den Wurmkönig besiegten. Odos Grab ist eines der ersten, das geplündert wurde. Bertolt schweigt aus Scham, weil er in jener Nacht Wache hatte und einschlief.',
      look: look('Mensch', { hair: 'lang', hairColor: '#d9d4c7', beard: 'vollbart', skin: '#e8b98f', shirtColor: '#5b3e28', eyes: '#6f7a82' }) }),
    npc({ name: 'Ysolde die Graue', description: 'Hochgewachsene Frau in grauem Reisemantel, eine Narbe über dem linken Auge.', personality: 'Wortkarg, wachsam, prüfend.', location: 'Dornhain – Goldener Krug', relation: 'neutral', known: true, important: true,
      knownInfo: 'Eine Reisende, die seit drei Tagen in der Taverne wohnt. „Die Graue“ nennt sie Marta, einen anderen Namen hat sie nicht verraten.', secrets: 'Agentin des Ordens der Wachenden Flamme, gegründet von Ysmay, einer der sieben Helden. Jagt Morvan seit Jahren. Weiß, dass er sechs Gräber öffnen muss, aber nicht, wer er wirklich ist.',
      look: look('Mensch', { hair: 'kurz', hairColor: '#7a7f87', scar: true, expression: 'grimmig', shirtColor: '#4a4238', eyes: '#4a6b8a' }), wears: ['kapuzenumhang'] }),
    npc({ name: 'Bauer Hennig', description: 'Hagerer Schafbauer mit sonnenverbranntem Nacken.', personality: 'Redet ohne Punkt und Komma, wenn er nervös ist.', location: 'Dornhain – Hennigs Weide', relation: 'freundlich', trust: 1, known: true,
      knownInfo: 'Vermisst sieben Schafe.', secrets: 'Hat in der Diebesnacht einen Goblin gesehen, der einen Sack trug. Aus dem Sack fiel ein Knochen – kein Schafsknochen. Er hat ihn vergraben und niemandem davon erzählt.',
      look: look('Mensch', { hair: 'wild', hairColor: '#b5562a', beard: 'stoppeln', skin: '#d9a77e', shirtColor: '#7a6a4f' }) }),
    npc({ name: 'Lysara', description: 'Dryade mit Haut wie heller Birkenrinde, in deren Haar im Herbst die Blätter fallen.', personality: 'Verspielt, uralt, antwortet gern mit Gegenfragen.', location: 'Die Hohle Eiche', relation: 'unbekannt', important: true,
      secrets: 'Weiß, wo die Goblinhöhlen liegen. Ihr Gefallen: Ein grünes Totenlicht, das die Goblins im Wald verloren haben, vergiftet die Wurzeln ihrer Eiche – es muss verschwinden. Sie erinnert sich an alle sieben Helden, auch an den siebten Namen.',
      look: look('Elf', { hair: 'lang', hairColor: '#7d2b1f', skin: '#c9c3a0', eyes: '#3f8a6b', shirtColor: '#3f5527', expression: 'laecheln' }) }),
    npc({ name: 'Quillon', description: 'Kurzsichtiger Astronom mit Tintenflecken bis zu den Ellbogen.', personality: 'Zerstreut, begeistert, vergisst das Essen.', location: 'Turm des Sternsehers', relation: 'unbekannt', important: true,
      secrets: 'Kann das Schlangensiegel deuten: Es ist das Wappen des Wurmkönigs. Hat berechnet, dass das Ritual nur bei Vollmond vollendet werden kann.',
      look: look('Gnom', { hair: 'locken', hairColor: '#d9d4c7', beard: 'schnurrbart', shirtColor: '#3d4770', eyes: '#6b4a9a' }), wears: ['robe'] }),
    npc({ name: 'Bruder Anselm', description: 'Alter Mönch mit ruhiger Stimme und zitternden Händen.', personality: 'Geduldig, sanft, trägt schwer an einem Geheimnis.', location: 'Kloster Morgenrot', relation: 'unbekannt',
      secrets: 'Hütet die Chronik über Vharoth. Eine Seite fehlt: Er hat sie selbst herausgerissen, weil darauf der Name des siebten Helden steht. Er gibt sie her, wenn man ihm sagt, dass Morvan Erlösung sucht.',
      look: look('Mensch', { hair: 'glatze', beard: 'vollbart', hairColor: '#d9d4c7', shirtColor: '#a89474', expression: 'neutral' }), wears: ['robe'] }),
    npc({ name: 'Hauptmann Elric Falkenstein', description: 'Kommandant der Stadtwache von Aurelion.', personality: 'Pflichtbewusst, misstrauisch gegenüber Abenteurern.', location: 'Aurelion', relation: 'unbekannt',
      secrets: 'Hat Berichte über Kultisten in Graufurt, die der Hof ignoriert. Nachfahre von Rodrik Falkenstein, dem Anführer der sieben Helden. Erfährt er vom geplünderten Grab, stellt er zehn Wachen für den Friedhof ab.',
      look: look('Mensch', { hair: 'kurz', hairColor: '#3b2a1c', beard: 'kinnbart', expression: 'grimmig' }), wears: ['platte'] }),
    npc({ name: 'Skrabb Zahnlos', description: 'Ein feister Goblinhäuptling mit Krone aus Blech.', personality: 'Feige, gierig, prahlerisch.', location: 'Goblinhöhlen', relation: 'feindlich',
      secrets: 'Liefert Morvan die Knochen, weil der ihm Gold versprochen hat. Hat Angst vor den grünen Totenlichtern, mit denen seine Leute die richtigen Gräber finden. Verrät Morvan sofort, wenn sein Leben bedroht ist.',
      look: look('Halbork', { build: 'ork', hair: 'irokese', hairColor: '#2f5d4a', skin: '#8c9a6a', eyes: '#d4a640', ears: 'spitz', expression: 'grimmig', shirtColor: '#5b3e28' }) }),
    npc({ name: 'Morvan der Bleiche', description: 'Ein hagerer Nekromant mit pergamentfarbener Haut.', personality: 'Kalt, geduldig, unendlich müde.', location: 'Ruinen von Kael-Thorn', relation: 'feindlich', important: true,
      secrets: 'Er ist der siebte Held. Das Blut des Wurmkönigs traf ihn beim letzten Schlag, seitdem kann er nicht sterben. Die anderen ließen seinen Namen aus dem Grabstein meißeln, weil sie fürchteten, was er wurde. Er will Vharoth wecken, damit der Fluch endet, und sei es mit der ganzen Welt. Auswege: ihn besiegen – oder ihm bei Vollmond am Steinkreis der Alten seinen Namen zurückgeben.',
      look: look('Mensch', { hair: 'lang', hairColor: '#d9d4c7', skin: '#d8d2bd', eyes: '#8a2b2b', expression: 'grimmig' }), wears: ['robe', 'kapuzenumhang'] }),
    npc({ name: 'Vharoth der Wurmkönig', description: 'Ein Drache aus Knochen und Finsternis, größer als eine Mühle.', personality: 'Hunger, der sprechen gelernt hat.', location: 'Grabmal des Wurmkönigs', relation: 'feindlich', status: 'tot', important: true,
      secrets: 'Liegt seit 300 Jahren unter dem Eisenzahn-Gebirge. Erwacht er, ist Akt 1 verloren und Akt 2 beginnt mit Flucht. Für Helden unter Stufe 8 nicht zu besiegen, nur zu bannen.',
      image: DRAGON_SKULL }),
  ];
}

const hand = (o: Partial<Handout> & Pick<Handout, 'title' | 'kind' | 'text' | 'from'>): Handout => ({ id: uid(), found: false, dmNotes: '', ...o });

export function seedHandouts(): Handout[] {
  return [
    hand({ title: 'Aushang am Goldenen Krug', kind: 'aushang', from: 'Bauer Hennig', found: true, foundOn: '3. Tag des Erntemonds',
      text: 'SIEBEN SCHAFE FORT!\n\nWer meine Tiere findet oder den Dieb am Kragen packt, bekommt 25 Goldstücke und so viel Käse, wie er tragen kann.\n\nDas Leitschaf hört auf den Namen Gudrun.\n\nHennig, Weide am Waldrand',
      dmNotes: 'Hängt an der Tür der Taverne.' }),
    hand({ title: 'Die Inschrift der Sieben', kind: 'inschrift', from: 'Friedhof von Dornhain',
      text: 'HIER RUHEN DIE SIEBEN,\nDIE DEN WURM BEZWANGEN\n\nRodrik Falkenstein\nYsmay, die Erste Flamme\nBrann Grimmfels\nLinnea vom Silberlauf\nOdo Ährenfeld\nAurelie von Morgenrot\n\n— — — — — —',
      dmNotes: 'Die siebte Zeile ist herausgemeißelt. Das siebte Grab war immer leer. Lesbar, sobald die Gruppe den großen Stein auf dem Friedhof untersucht.' }),
    hand({ title: 'Brief mit dem Schlangensiegel', kind: 'brief', from: 'M.', seal: 'schlange', sealed: true,
      text: 'Skrabb,\n\nzwei hast du geliefert, vier fehlen noch. Das Licht zeigt euch, unter welchem Stein ihr graben müsst. Rührt die anderen Toten nicht an. Sie haben niemandem etwas getan.\n\nDen siebten lass meine Sorge sein.\n\nBring sie nach Kael-Thorn. Und hör auf, Schafe zu stehlen. Du machst die Bauern wach.\n\nM.',
      dmNotes: 'In der Truhe in Skrabbs Thronsaal. Passe die Zahlen an, wenn inzwischen mehr Gräber geplündert sind.' }),
    hand({ title: 'Ysoldes versiegelter Brief', kind: 'brief', from: 'Ysolde', seal: 'flamme', sealed: true,
      text: 'An Hauptmann Elric Falkenstein, persönlich.\n\nEr ist zurück. Zwei Gräber in Dornhain sind leer, darunter das deines Ahnen. Der Hof wird es nicht glauben. Du musst es.\n\nTraue dem Überbringer dieses Briefes, wenn das Siegel unversehrt ist. Ist es gebrochen, weißt du, was für ein Mensch vor dir steht.\n\nDie Flamme wacht.\nY.',
      dmNotes: 'Wird mit der Quest „Ein Brief nach Aurelion“ übergeben. Öffnen die Spieler ihn, verliert Falkenstein Vertrauen und Ysolde auch.' }),
    hand({ title: 'Chronik von Morgenrot, Blatt 9', kind: 'chronik', from: 'Bruder Anselm',
      text: 'Im Jahre 742 zogen sieben aus, den Wurmkönig zu bezwingen. Vier Tage währte der Kampf. Am Ende war es der Jüngste, der den Stoß führte, und das schwarze Blut ging über ihn wie ein Regen.\n\nSechs kehrten heim. Von dem siebten sagten sie, er sei gefallen.\n\nSie sagten es alle mit denselben Worten.',
      dmNotes: 'Im Kloster Morgenrot. Das nächste Blatt fehlt.' }),
    hand({ title: 'Das herausgerissene Blatt', kind: 'chronik', from: 'Bruder Anselm',
      text: 'Er stand drei Nächte vor dem Tor und bat um Einlass. Er blutete nicht. Er atmete nicht. Er weinte.\n\nRodrik gab den Befehl, nicht zu öffnen.\n\nAuf dem Stein stand sein Name, bis zum Winter. Dann nahmen sie ihm auch den.\n\nEr hieß Morvan. Er war neunzehn.',
      dmNotes: 'Der Wendepunkt von Akt 1. Gibt den Spielern die Möglichkeit, Morvan zu erlösen statt zu töten.' }),
  ];
}

export function seedClocks(): Clock[] {
  return [
    newClock({ name: 'Das Ritual des Wurmkönigs', segments: 7, filled: 2, visible: false, everyDays: 4, nextDay: START_TIME.day + 4, finaleAtFullMoon: true,
      description: 'Sechs Gräber, ein Vollmond.',
      dmNotes: 'Jeder Abschnitt = ein geplündertes Heldengrab. Der siebte Abschnitt füllt sich erst bei Vollmond (15. Tag des Monats). Die Spieler können die Uhr aufhalten: Friedhof bewachen (Uhr anhalten), Skrabb ausschalten (Uhr anhalten, bis Morvan selbst kommt), Knochen zurückholen (Uhr zurückdrehen).',
      steps: [
        { text: '', dm: 'Rodrik Falkensteins Grab, vor Spielbeginn.' },
        { text: '', dm: 'Odo Ährenfelds Grab, vor Spielbeginn. Bertolt hatte Wache.' },
        { text: 'Auf dem Friedhof von Dornhain ist über Nacht ein weiteres Grab geöffnet worden. Die Erde ist noch feucht.', dm: 'Brann Grimmfels.' },
        { text: 'Im ganzen Dorf bellen nachts die Hunde. Am Morgen fehlt auf dem Friedhof wieder ein Toter.', dm: 'Linnea vom Silberlauf.' },
        { text: 'Über dem Friedhof steht ein grünlicher Schimmer, den jetzt alle sehen. Familien packen ihre Karren.', dm: 'Aurelie von Morgenrot.' },
        { text: 'Das letzte Heldengrab ist leer. Im Osten steigt schwarzer Rauch auf, und die Vögel sind verstummt.', dm: 'Ysmay. Morvan bricht zum Grabmal auf. Beim nächsten Vollmond ist es so weit.' },
        { text: 'Um Mitternacht bebt die Erde bis nach Aurelion. Etwas unter dem Eisenzahn-Gebirge holt Luft.', dm: 'Vharoth erwacht.' },
      ] }),
    newClock({ name: 'Angst in Dornhain', segments: 4, filled: 0, visible: true, everyDays: 3, nextDay: START_TIME.day + 3,
      description: 'Je länger die Überfälle dauern, desto verzweifelter werden die Leute.',
      dmNotes: 'Anhalten, sobald die Goblins besiegt oder vertrieben sind.',
      steps: [
        { text: 'Bei der Mühle fehlt Mehl, bei Hennig noch ein Schaf. Marta verriegelt jetzt schon bei Sonnenuntergang die Tür.', dm: 'Preise +10 %.' },
        { text: 'Ein Heuschober ist abgebrannt. Zwei Familien sind fortgezogen.', dm: 'Vertrauen aller Dorfbewohner −1.' },
        { text: 'Junge Männer mit Mistgabeln sind in den Wald gezogen. Nicht alle sind zurückgekommen.', dm: 'Der Müllerssohn Jost ist Gefangener in den Goblinhöhlen.' },
        { text: 'Dornhain ist fast verlassen. In der Taverne brennt nur noch eine Kerze.', dm: 'Marta bleibt. Alle anderen sind in Weidenfurt.' },
      ] }),
    newClock({ name: 'Das Vertrauen der Grauen', kind: 'fortschritt', segments: 4, filled: 0, visible: true,
      description: 'Die Fremde am Fenster beobachtet euch genau.',
      dmNotes: 'Je ein Abschnitt für: Ehrlichkeit, Mut, Hilfe ohne Lohn, ein gelöstes Rätsel. Voll: Sie gibt der Gruppe den Brief nach Aurelion und bietet ihre Klinge an.',
      steps: [{ text: '', dm: 'Sie nickt der Gruppe zu.' }, { text: '', dm: 'Sie warnt vor den grünen Lichtern.' }, { text: '', dm: 'Sie zeigt das Zeichen der Flamme.' }, { text: 'Die Graue setzt sich an euren Tisch und legt einen versiegelten Brief vor euch hin.', dm: 'Quest „Ein Brief nach Aurelion“ aktivieren, Fundstück „Ysoldes versiegelter Brief“ geben.' }] }),
  ];
}
