// Schreibt die Bildnamen samt Erläuterung für das Sprachmodell nach ext/app/data/symbole.json.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ZEICHNUNG } from '../src/lib/bilderbuch/zeichnungen.js';

const HINWEIS = {
  moehre: 'Karotte, Gelbe Rübe, Mohrrübe', rotebete: 'Rote Rübe, Randen',
  tuete: 'Tütchen: Backpulver, Hefe, Natron, Gelatine, Agar', becher: 'Schmand, Crème fraîche, saure Sahne, Margarine', creme: 'Quark, Frischkäse, Ricotta, Mascarpone, Labneh',
  keule: 'Hähnchenschenkel, Putenkeule, Lammkeule, Lamm- und Ziegenfleisch', steak: 'Rind, Kalb, Wild, Innereien', schwein: 'mageres Schweinefleisch, Schulter, Nacken', huhn: 'ganzes Huhn, Brust, Flügel, Pute',
  hack: 'Hackfleisch jeder Art', fisch: 'Fisch außer Lachs, Thunfisch', sardelle: 'Sardellen, Anchovis, Trockenfisch', garnele: 'Garnelen, Scampi, Meeresfrüchte gemischt', trockengarnele: 'getrocknete Garnelen',
  muschel: 'Venusmuscheln, Austern, Herzmuscheln', wurst: 'Bratwurst, Merguez, Sucuk', salami: 'Salami, Chorizo', schinken: 'Schinken, Speck', bacon: 'Frühstücksspeck in Streifen',
  oel: 'Speiseöl jeder Art', sauce: 'Würzsauce allgemein, Worcester, Barbecue', sojasauce: 'Sojasauce, Tamari, Ponzu, Ketjap', sake: 'Sake, Mirin, Reiswein, Shaoxing', schnaps: 'Rum, Whisky, Pisco, Likör', wein: 'Wein, Sekt, Portwein',
  sirup: 'Ahornsirup, Agavendicksaft, Reissirup, Melasse', bruehe: 'Brühe, Fond, Dashi', nussmus: 'Erdnussbutter, Mandelmus', sesampaste: 'Tahin', marmelade: 'Marmelade, Chutney', sambal: 'Chilipaste im Glas, Harissa',
  gewuerz: 'rotes Gewürzpulver, Paprikapulver, allgemeines Gewürz', kuemmel: 'Kümmel, Anis, Wacholder', kreuzkuemmel: 'Kreuzkümmel, Fenchelsaat, Ajowan', garam: 'braune Gewürzmischung: Garam Masala, Baharat, Advieh', berbere: 'rote Gewürzmischung: Berbere, Cajun, Shichimi',
  zatar: 'grüne getrocknete Kräutermischung, Bockshornkleeblätter', gochugaru: 'Chiliflocken, Chilipulver, Pul Biber', currypulver: 'Currypulver, Asafoetida', rasel: 'Ras el-Hanout', kraeuter: 'Oregano, Majoran, Kräuter gemischt', fuenfgewuerz: 'Fünf-Gewürze-Pulver',
  blattgruen: 'Spinat, Mangold, Rucola, Blattgemüse', salat: 'Kopfsalat, Feldsalat, Eisberg', kohl: 'Weißkohl, Spitzkohl, Sauerkraut', wirsing: 'Wirsing, Grünkohl', pakchoi: 'Pak Choi, Senfkohl, Wasserspinat', gemuese: 'Gemüse gemischt', obst: 'Obst gemischt', trockenobst: 'Rosinen, getrocknete Früchte',
  pilz: 'Champignons, Austernpilze, gemischte Pilze', morchel: 'Mu-Err, Morcheln', kombu: 'Kombu, Wakame, Algen', nori: 'Nori-Blätter, Gim', orange: 'Orange, Mandarine', pfirsich: 'Pfirsich, Aprikose, Nektarine', cranberry: 'Cranberry, Johannisbeere, Preiselbeere', limettetrocken: 'getrocknete Limette',
  koerner: 'Couscous, Bulgur, Quinoa, Hirse, Graupen', mehl: 'Mehl, Grieß, Paniermehl', staerke: 'Speisestärke, Tapioka', hafer: 'Haferflocken, andere Flocken', nudeln: 'kurze Pasta', spaghetti: 'lange Pasta', mienudeln: 'Mie, Ramen, Eiernudeln', kerne: 'Pinienkerne, Sonnenblumenkerne', nuss: 'Haselnuss, Macadamia, Marone, Nüsse allgemein',
  tortilla: 'Weizentortilla, Wrap', fladenbrot: 'Pita, Lavash, Roti', teig: 'Blätterteig, Filo, Yufka, Pizzateig', wantan: 'Teigblätter für Teigtaschen', teigtasche: 'gefüllte Teigtaschen', brot: 'Brot, Brötchen, Baguette', keks: 'Kekse, Spekulatius, Cracker', holz: 'Holzspieße, Räucherchips',
  kidney: 'rote Bohnen', bohnen: 'grüne Bohnen', limabohnen: 'Limabohnen, dicke Bohnen, Mungbohnen', bohnenweiss: 'weiße Bohnen, Sojabohnen', bohnenschwarz: 'schwarze Bohnen', linsen: 'braune oder grüne Linsen', linsengelb: 'gelbe Linsen, Chana Dal, Schälerbsen',
  kokosdose: 'Kokosmilch, Kokoscreme', kokos: 'Kokosnuss, Kokosraspel, Kokoswasser', kondensmilch: 'Kondensmilch in der Dose', milch: 'Milch, Sahne, Buttermilch', ghee: 'Ghee, Butterschmalz', feta: 'Feta, Queso Fresco, Ziegenkäse', kaese: 'Käse allgemein, Parmesan', palmzucker: 'Palmzucker, Jaggery, Panela', zucker: 'Zucker jeder Art',
  tomatendose: 'passierte oder stückige Tomaten', jalapeno: 'grüne Chili', chiligelb: 'Ají Amarillo, gelbe Chili', chilitrocken: 'getrocknete Chili, Ancho, Chipotle', chili: 'rote frische Chili', maisweiss: 'Choclo, Hominy', maislila: 'lila Mais', roestmais: 'Cancha, gerösteter Mais', mais: 'Mais, Polenta', kartoffelgelb: 'gelbe Kartoffel, Olluco',
  lilie: 'getrocknete Blüten', berberitze: 'Berberitzen, Goji, Hibiskus', eis: 'Eiswürfel, Speiseeis', saft: 'Fruchtsaft, Limonade', gochujang: 'Gochujang, Doubanjiang, Ssamjang', hoisin: 'Hoisin, süße Bohnenpaste', daikon: 'Daikon, weißer Rettich, Meerrettich', knochen: 'Knochen, Karkassen, Beinscheibe', senfkoerner: 'Senfsaat',
};
const namen = Object.keys(ZEICHNUNG).filter((n) => n !== 'teller');
const fremd = Object.keys(HINWEIS).filter((n) => !namen.includes(n));
if (fremd.length) throw new Error('Hinweis ohne Bild: ' + fremd);
const ziel = fileURLToPath(new URL('../../ext/app/data/symbole.json', import.meta.url));
writeFileSync(ziel, JSON.stringify(Object.fromEntries(namen.map((n) => [n, HINWEIS[n] || ''])), null, 1) + '\n');
console.log(namen.length, 'Bilder →', ziel);
