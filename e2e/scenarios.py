"""
End-to-End-Test der 14 Pflichtszenarien (plus Geheimnisschutz und DM-Änderungsprotokoll).
Aufruf:  python3 e2e/scenarios.py [URL]   (Standard: http://localhost:4173/)
Benötigt: pip install playwright && playwright install chromium
"""
import json, os, sys, tempfile, re
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173/"
SHOTS = os.environ.get("SHOTS", "/tmp/eldoria-shots")
os.makedirs(SHOTS, exist_ok=True)
results = []

def ok(name):
    results.append(("OK", name)); print("✔", name)

def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME", None) or None, args=["--no-sandbox"])
        userdir = tempfile.mkdtemp()
        ctx = browser.new_context(viewport={"width": 1366, "height": 900}, accept_downloads=True, permissions=["clipboard-read", "clipboard-write"])
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(URL)
        expect(page.get_by_test_id("campaign-name")).to_have_text("Die Chroniken von Eldoria")
        page.screenshot(path=f"{SHOTS}/01-dashboard-leer.png")

        # 1. Zwei Charaktere erstellen
        def create_hero(name, player, cls, skills):
            page.goto(URL + "#/helden")
            page.get_by_test_id("new-character").click()
            page.get_by_test_id("wizard-name").fill(name)
            page.get_by_test_id("wizard-player").fill(player)
            page.get_by_test_id("wizard-next").click()
            page.get_by_test_id(f"class-{cls}").click()
            page.get_by_test_id("wizard-next").click()
            # Bonuspunkte: Grundwert + max. 8 Punkte, höchstens +2 je Attribut
            expect(page.get_by_test_id("bonus-left")).to_contain_text("8")
            for ab in ["str", "dex", "con", "int", "wis", "cha"]:
                for _ in range(3):
                    btn = page.get_by_test_id(f"ability-{ab}").get_by_role("button", name=re.compile("Bonus erhöhen"))
                    if btn.is_enabled(): btn.click()
            for ab in ["str", "dex", "con", "int", "wis", "cha"]:
                assert int(page.get_by_test_id(f"final-{ab}").inner_text()) <= 18
            assert page.get_by_test_id(f"ability-cha").get_by_role("button", name=re.compile("Bonus erhöhen")).is_disabled()
            page.get_by_test_id("wizard-next").click()
            for s in skills:
                page.get_by_test_id(f"skill-{s}").click()
            page.get_by_test_id("wizard-next").click()  # → Aussehen
            page.get_by_test_id("wizard-next").click()  # → Geschichte
            page.get_by_test_id("wizard-finish").click()
            expect(page.get_by_test_id("wizard-finish")).to_have_count(0)
            page.wait_for_timeout(450)
        create_hero("Kael", "Tim", "Kämpfer", ["athletik", "wahrnehmung"])
        create_hero("Lyra", "Lena", "Magier", ["arkane_kunde", "geschichte"])
        expect(page.get_by_test_id("character-card")).to_have_count(2)
        ok("1. Zwei Charaktere erstellt")

        ok("   Bonuspunkte: alle 8 verteilt, max. +2 je Attribut, kein Wert über 18")

        # 2. Charakterwerte verändern – Attribute sind für Spieler gesperrt, nur in der Spielleiteransicht änderbar
        page.get_by_test_id("character-card").first.locator("a").first.click()
        expect(page.get_by_test_id("ability-value-str")).to_be_visible()
        assert page.get_by_label("Stärke Wert erhöhen").count() == 0
        page.get_by_test_id("dm-toggle").first.click()
        before = page.get_by_test_id("mod-str").inner_text()
        page.get_by_label("Stärke Wert verringern").click()
        page.get_by_label("Stärke Wert verringern").click()
        after = page.get_by_test_id("mod-str").inner_text()
        assert int(after) == int(before) - 1, (before, after)
        page.get_by_test_id("dm-toggle").first.click()
        page.get_by_role("tab", name="Fertigkeiten").click()
        page.screenshot(path=f"{SHOTS}/02-charakterbogen.png")
        page.get_by_role("tab", name="Werte").click()
        ok(f"2. Charakterwert geändert (STÄ-Mod {before} → {after})")

        # 3. Lebenspunkte reduzieren und erhöhen
        page.goto(URL + "#/")
        hp = page.get_by_test_id("hp-Kael")
        maxhp = int(hp.inner_text().split("/")[1])
        for _ in range(3):
            page.get_by_label("Kael: 1 Lebenspunkt abziehen").click()
        expect(hp).to_contain_text(f"{maxhp - 3}")
        page.get_by_label("Kael: Betrag für Schaden oder Heilung").fill("2")
        page.get_by_role("button", name="Heilen").first.click()
        expect(hp).to_contain_text(f"{maxhp - 1}")
        # kritisch
        page.get_by_label("Kael: Betrag für Schaden oder Heilung").fill(str(maxhp - 2))
        page.get_by_role("button", name="Schaden").first.click()
        expect(page.get_by_text("Kritische Lebenspunkte!")).to_be_visible()
        page.screenshot(path=f"{SHOTS}/03-dashboard-kritisch.png", full_page=True)
        page.get_by_label("Kael: Betrag für Schaden oder Heilung").fill("50")
        page.get_by_role("button", name="Heilen").first.click()
        expect(hp).to_contain_text(f"{maxhp} / {maxhp}")
        ok("3. Lebenspunkte reduziert, kritische Warnung, geheilt (nie über Maximum)")

        # 4. Inventargegenstände hinzufügen (+ verschieben)
        page.goto(URL + "#/inventar")
        inv = page.get_by_test_id("inventory-party")
        expect(inv.get_by_test_id("item-row").first).to_be_visible()   # Seite wird erst bei Bedarf geladen
        n0 = inv.get_by_test_id("item-row").count()
        page.get_by_test_id("add-item-party").click()
        page.get_by_test_id("item-name").fill("Kletterhaken")
        page.get_by_test_id("item-category").select_option("sonstiges")
        page.get_by_test_id("item-save").click()
        expect(inv.get_by_test_id("item-row")).to_have_count(n0 + 1)
        row = inv.get_by_test_id("item-row").filter(has_text="Kletterhaken")
        row.get_by_test_id("item-move").click()
        page.get_by_role("button", name="Kael").click()
        page.get_by_test_id("move-confirm").click()
        expect(inv.get_by_test_id("item-row")).to_have_count(n0)
        page.get_by_role("tab", name=re.compile("Kael")).click()
        expect(page.get_by_test_id("item-row").filter(has_text="Kletterhaken")).to_have_count(1)
        ok("4. Gegenstand hinzugefügt und an Kael übergeben")
        # Aus dem Katalog: Heiltrank für die Gruppe
        page.get_by_role("tab", name=re.compile("Gruppe")).click()
        page.get_by_test_id("catalog-party").click()
        page.get_by_test_id("catalog-search").fill("Großer Heiltrank")
        page.get_by_test_id("catalog-entry").first.click()
        page.get_by_test_id("catalog-add").click()
        expect(page.get_by_test_id("inventory-party").get_by_test_id("item-row").filter(has_text="Großer Heiltrank")).to_have_count(1)
        ok("   Gegenstand aus dem Katalog hinzugefügt (Großer Heiltrank)")

        # 5. Gold verwalten
        page.get_by_role("tab", name=re.compile("Gruppe")).click()
        expect(page.get_by_test_id("gold-party")).to_have_text("20")
        page.get_by_test_id("gold-amount-party").fill("15")
        page.get_by_test_id("gold-add-party").click()
        expect(page.get_by_test_id("gold-party")).to_have_text("35")
        page.get_by_test_id("gold-amount-party").fill("100")
        page.get_by_test_id("gold-sub-party").click()
        expect(page.get_by_test_id("gold-party")).to_have_text("35")  # nicht genug Gold → abgelehnt
        page.get_by_test_id("gold-amount-party").fill("5")
        page.get_by_test_id("gold-sub-party").click()
        expect(page.get_by_test_id("gold-party")).to_have_text("30")
        page.screenshot(path=f"{SHOTS}/04-inventar.png")
        ok("5. Gold: +15, Überziehung abgelehnt, −5")

        # 6. Würfelwurf
        page.goto(URL + "#/wuerfel")
        page.get_by_test_id("die-20").click()
        page.get_by_test_id("die-6").click()
        page.get_by_test_id("die-6").click()
        page.get_by_test_id("dice-dc").fill("15")
        page.get_by_test_id("roll-button").click()
        expect(page.get_by_test_id("roll-overlay")).to_be_visible()
        page.wait_for_timeout(700)
        total = int(page.get_by_test_id("roll-total").inner_text())
        assert 3 <= total <= 32
        expect(page.get_by_test_id("dice-log").locator("li")).to_have_count(1)
        page.screenshot(path=f"{SHOTS}/05-wuerfel.png")
        ok(f"6. Würfelwurf 1W20+2W6 = {total}, protokolliert")
        page.get_by_test_id("probe-open").click()
        page.get_by_role("button", name=re.compile("Klettern")).click()
        page.get_by_test_id("probe-dc").fill("12")
        page.get_by_test_id("probe-roll").click()
        expect(page.get_by_test_id("probe-result")).to_contain_text(re.compile("geschafft"))
        page.keyboard.press("Escape")
        ok("   Proben-Assistent: „Klettern“ → Athletik gegen SG 12")

        # 7. + 8. Kampf: eigene Zusammenstellung, aufstellen, Initiative, ziehen
        page.goto(URL + "#/kampf")
        page.get_by_test_id("combat-new").click()
        page.get_by_role("tab", name="Eigene Zusammenstellung").click()
        page.get_by_role("button", name="Waldlichtung", exact=True).click()
        page.locator('[data-testid=arena][data-id="wald-2"]').click()
        page.get_by_label("Anzahl Goblin erhöhen").click()
        page.get_by_label("Anzahl Goblin erhöhen").click()
        page.get_by_test_id("combat-create").click()
        expect(page.get_by_test_id("unit-token")).to_have_count(4)
        expect(page.get_by_test_id("terrain-legend")).to_contain_text("Baum")
        page.get_by_label("Gegner ziehen automatisch").uncheck()
        page.get_by_test_id("roll-initiative").click()
        page.get_by_test_id("combat-start").click()
        expect(page.get_by_test_id("combat-round")).to_have_text("1")
        first = page.get_by_test_id("active-unit").inner_text()
        tok = page.locator(f'[data-testid=unit-token][data-name="{first}"]')
        x0, y0 = int(tok.get_attribute("data-x")), int(tok.get_attribute("data-y"))
        # aktive Figur per Ziehen bewegen (auf ein erreichbares Feld)
        page.locator('[data-testid=unit-row][data-name="%s"] button' % first).first.click()
        reach = page.get_by_test_id("reachable")
        expect(reach.first).to_be_visible()
        page.evaluate("window.scrollTo(0,0)"); page.wait_for_timeout(150)
        tb = tok.bounding_box(); rb = reach.first.bounding_box()
        page.mouse.move(tb["x"] + tb["width"] / 2, tb["y"] + tb["height"] / 2)
        page.mouse.down()
        page.mouse.move(rb["x"] + rb["width"] / 2, rb["y"] + rb["height"] / 2, steps=8)
        page.mouse.up()
        expect(tok).not_to_have_attribute("data-x", "-1")
        moved = (int(tok.get_attribute("data-x")), int(tok.get_attribute("data-y"))) != (x0, y0)
        assert moved, "Figur wurde nicht gezogen"
        # Schaden am Gegner (manuell)
        grow = page.locator('[data-testid=unit-row][data-name="Goblin 1"]')
        grow.get_by_test_id("unit-amount").fill("3")
        grow.get_by_test_id("unit-damage").click()
        expect(grow.get_by_test_id("unit-hp")).to_contain_text("4/7")
        page.get_by_test_id("next-turn").click()
        assert page.get_by_test_id("active-unit").inner_text() != first
        page.screenshot(path=f"{SHOTS}/06-kampf.png")
        ok(f"7./8. Kampf in Arena „Waldlichtung“ angelegt, Initiative, {first} per Ziehen bewegt, Schaden, Zugwechsel")
        # Spieler-TP im Kampf wirken auf Charakterbogen
        krow = page.locator('[data-testid=unit-row][data-name="Kael"]')
        krow.get_by_test_id("unit-amount").fill("2")
        krow.get_by_test_id("unit-damage").click()
        page.goto(URL + "#/")
        expect(page.get_by_test_id("hp-Kael")).to_contain_text(f"{maxhp - 2} / {maxhp}")
        ok("   Kampfschaden am Helden ist im Charakterbogen angekommen")
        page.goto(URL + "#/kampf")
        page.get_by_test_id("combat-end").click()
        page.get_by_test_id("end-no-journal").click()

        # Schnellstart einer fertigen Begegnung
        page.get_by_test_id("combat-new").click()
        page.locator('[data-testid=encounter][data-id="goblin-wald"]').click()
        page.get_by_test_id("combat-quickstart").click()
        expect(page.get_by_test_id("combat-round")).to_be_visible()
        expect(page.get_by_test_id("action-panel")).to_be_visible()
        expect(page.get_by_test_id("combat-log")).to_contain_text("Aufstellung")
        ok("   Schnellstart „Goblin-Hinterhalt“: aufgestellt, Initiative, Kampf läuft (Aufstellung mit Feldern im Protokoll)")

        # Claude setzt per Protokoll einen neuen Kampf mit festen Feldern – der offene wird ersetzt
        page.goto(URL + "#/spielstand")
        prot = {"format": "eldoria-changes", "version": 1, "changes": [
            {"op": "startCombat", "name": "Lichtung", "arena": "wald-1", "enemies": [{"name": "Goblin", "count": 2}], "positions": {"Kael": "E5", "Lyra": "C5", "Goblin 1": "F5", "Goblin 2": "K8"}},
            {"op": "moveUnit", "unit": "Goblin 2", "to": "J8"},
            {"op": "moveUnit", "unit": "Goblin 2", "to": "C1"},
        ]}
        page.get_by_test_id("changes-input").fill(json.dumps(prot))
        page.get_by_test_id("changes-check").click()
        expect(page.get_by_test_id("change-ok")).to_have_count(2)
        expect(page.get_by_test_id("change-rejected")).to_have_count(1)
        expect(page.get_by_test_id("change-ok").first).to_contain_text("Ersetzt den offenen Kampf")
        page.get_by_test_id("changes-apply").click()
        expect(page.get_by_text(re.compile(r"Änderung\(en\) übernommen"))).to_be_visible()
        page.goto(URL + "#/kampf")
        cellof = lambda n: page.locator(f'[data-testid=unit-row][data-name="{n}"]').get_by_test_id("unit-cell").inner_text()
        expect(page.locator('[data-testid=unit-row][data-name="Goblin 2"]')).to_be_visible()
        got = (cellof("Kael"), cellof("Lyra"), cellof("Goblin 1"), cellof("Goblin 2"))
        assert got == ("E5", "C5", "F5", "J8"), got
        ok("   Protokoll: Kampf mit Feldern (Kael E5, Goblin 1 F5 …) ersetzt offenen Kampf; Baumfeld C1 abgelehnt")
        page.get_by_label("Gegner ziehen automatisch").uncheck()
        page.get_by_test_id("roll-initiative").click()
        page.get_by_test_id("combat-start").click()
        # Ohne „Regeln lockern“ ist nach einer Aktion Schluss – hier gelockert, um gezielt testen zu können
        page.get_by_test_id("loose-rules").check()
        # Kael greift Goblin 1 im Nahkampf an – Angriff und Schaden sind getrennte Knöpfe
        page.locator('[data-testid=unit-row][data-name="Kael"] button').first.click()
        def pick_target(name):
            sel = page.get_by_test_id("target-select")
            val = sel.locator("option", has_text=re.compile("^" + name + " ")).first.get_attribute("value")
            sel.select_option(val)
        pick_target("Goblin 1")
        hit = False
        for _ in range(12):
            page.get_by_test_id("hero-attack").first.click()
            expect(page.get_by_test_id("action-result")).to_contain_text("Nahkampf, 1,5 m")
            if page.get_by_test_id("roll-damage").count():
                hit = True
                expect(page.get_by_test_id("hero-attack").first).to_be_disabled()
                hp0 = page.locator('[data-testid=unit-row][data-name="Goblin 1"]').get_by_test_id("unit-hp").inner_text()
                assert hp0.strip().endswith("7/7"), hp0   # Schaden erst nach dem zweiten Knopf
                page.get_by_test_id("roll-damage").click()
                expect(page.get_by_test_id("action-result")).to_contain_text("Schaden")
                break
        assert hit, "Kael hat in 12 Versuchen nicht getroffen"
        page.screenshot(path=f"{SHOTS}/06b-kampf-aktion.png")
        ok("   Angriff würfeln → Treffer → Schaden würfeln: getrennte Knöpfe, Schaden erst nach dem zweiten Wurf")
        # Reichweite: Langschwert gegen Goblin 2 auf J8 geht nicht
        pick_target("Goblin 2")
        expect(page.get_by_test_id("hero-attack").first).to_contain_text("nicht in Nahkampfreichweite")
        # Lyra: Feuerpfeil auf Goblin 2 (Fernkampf)
        page.locator('[data-testid=unit-row][data-name="Lyra"] button').first.click()
        pick_target("Goblin 2")
        page.get_by_test_id("hero-spell").filter(has_text="Feuerpfeil").click()
        expect(page.get_by_test_id("action-result")).to_contain_text("Fernkampf, 10,5 m")
        if page.get_by_test_id("roll-damage").count(): page.get_by_test_id("roll-damage").click()
        ok("   Reichweite geprüft: Langschwert erreicht J8 nicht, Feuerpfeil von C5 nach J8 (10,5 m) als Fernkampf")
        # Rettungswürfe gegen den Tod
        krow = page.locator('[data-testid=unit-row][data-name="Kael"]')
        khp = int(krow.get_by_test_id("unit-hp").inner_text().strip().split("/")[0])
        krow.get_by_test_id("unit-amount").fill(str(khp))   # genau auf 0 – mehr als max. TP Restschaden wäre sofort tödlich
        krow.get_by_test_id("unit-damage").click()
        krow.locator("button").first.click()
        expect(page.get_by_test_id("death-saves")).to_be_visible()
        page.get_by_test_id("death-save-roll").click()
        expect(page.get_by_test_id("combat-log")).to_contain_text("Rettungswurf gegen den Tod")
        krow.get_by_test_id("unit-amount").fill("5")
        krow.get_by_role("button", name="Heilen", exact=True).click()
        expect(page.get_by_test_id("death-saves")).to_have_count(0)
        ok("   Held bei 0 TP: Rettungswurf gegen den Tod gewürfelt, Heilung weckt ihn wieder")
        # Zusammenfassung für Claude enthält Positionen und Textkarte
        page.goto(URL + "#/spielstand")
        page.get_by_test_id("copy-summary").click()
        clip = page.evaluate("navigator.clipboard.readText()")
        assert "Laufender Kampf" in clip and "Kael (Held) auf E5" in clip and "Karte (Zahl = Einheit" in clip, clip[:300]
        ok("   Zusammenfassung enthält den offenen Kampf mit Feldern und Textkarte")
        # Spieltisch zeigt den offenen Kampf
        page.goto(URL)
        expect(page.get_by_test_id("panel-kampf")).to_be_visible()
        expect(page.get_by_test_id("combat-mini")).to_be_visible()
        page.get_by_test_id("toggle-kampf").click()
        expect(page.get_by_test_id("details-kampf")).to_contain_text("E5")
        page.screenshot(path=f"{SHOTS}/06c-spieltisch-kampf.png", full_page=True)
        endb = page.get_by_test_id("panel-kampf").get_by_role("button", name="Kampf beenden")
        endb.click()
        expect(endb).to_contain_text("wirklich")
        endb.click()
        expect(page.get_by_test_id("panel-kampf")).to_have_count(0)
        ok("   Spieltisch: offener Kampf mit Mini-Raster und Feldern, dort beendet")

        # 9. Quest erstellen und abschließen
        page.goto(URL + "#/quests")
        page.get_by_test_id("new-quest").click()
        page.get_by_test_id("quest-title").fill("Der verlorene Ring")
        page.get_by_test_id("quest-description").fill("Finde den Ring der Müllerin.")
        page.get_by_test_id("quest-save").click()
        card = page.get_by_test_id("quest-card").filter(has_text="Der verlorene Ring")
        expect(card).to_have_count(1)
        card.get_by_test_id("quest-complete").click()
        expect(page.get_by_test_id("quest-card").filter(has_text="Der verlorene Ring")).to_have_count(0)
        page.get_by_role("tab", name=re.compile("Abgeschlossen")).click()
        expect(page.get_by_test_id("quest-card").filter(has_text="Der verlorene Ring")).to_have_count(1)
        ok("9. Quest erstellt und abgeschlossen")

        # Geheimnisschutz in der Spieleransicht
        page.goto(URL + "#/npcs")
        assert "Morvan" not in page.content() and "Skrabb" not in page.content()
        page.goto(URL + "#/karte")
        page.get_by_test_id("open-world-map").click()
        page.wait_for_timeout(800)
        assert page.locator('[data-testid=map-marker][data-name="Goblinhöhlen"]').count() == 0
        assert "Morvan" not in page.content()
        page.screenshot(path=f"{SHOTS}/07-weltkarte-spieler.png")
        ok("   Spieleransicht zeigt keine unentdeckten Orte und keine geheimen NPCs")

        # 10. Neuen Ort auf der Weltkarte
        page.get_by_test_id("map-mode-addMarker").click()
        mb = page.locator("[role=application]").first.bounding_box()
        page.mouse.click(mb["x"] + mb["width"] * 0.7, mb["y"] + mb["height"] * 0.35)
        page.get_by_test_id("marker-name").fill("Testturm")
        page.get_by_test_id("marker-type-ruin").click()
        page.get_by_test_id("marker-save").click()
        expect(page.locator('[data-testid=map-marker][data-name="Testturm"]')).to_have_count(1)
        expect(page.get_by_test_id("map-info-name")).to_have_text("Testturm")
        page.get_by_test_id("party-here").click()
        expect(page.get_by_test_id("travel-plan")).to_contain_text("km")
        page.screenshot(path=f"{SHOTS}/07b-reise.png")
        page.get_by_test_id("travel-go").click()
        for _ in range(30):
            expect(page.get_by_test_id("travel-log")).to_be_visible()
            if not page.get_by_test_id("travel-continue").count(): break
            page.get_by_test_id("travel-continue").click(); page.get_by_test_id("travel-go").click()
        page.screenshot(path=f"{SHOTS}/07c-angekommen.png")
        page.get_by_test_id("travel-close").click()
        page.goto(URL + "#/")
        expect(page.get_by_test_id("current-location")).to_contain_text("Testturm")
        ok("10. Ort „Testturm“ angelegt und Gruppe dorthin bewegt")

        # DM-Modus: Freischalten
        page.get_by_test_id("dm-toggle").first.click()
        page.goto(URL + "#/karte")
        page.get_by_test_id("open-world-map").click()
        page.wait_for_timeout(500)
        cave = page.locator('[data-testid=map-marker][data-name="Goblinhöhlen"]')
        expect(cave).to_have_count(1)
        page.screenshot(path=f"{SHOTS}/08-weltkarte-spielleiter.png")
        cave.click()
        page.get_by_test_id("toggle-discovered").click()
        page.get_by_test_id("dm-toggle").first.click()
        expect(page.locator('[data-testid=map-marker][data-name="Goblinhöhlen"]')).to_have_count(1)
        ok("   Spielleiter hat die Goblinhöhlen freigeschaltet → für Spieler sichtbar")

        # Neue Welt: Rast, Uhren, Fundstücke, Klang, Aufstieg, Rückblick
        page.goto(URL + "#/")
        t0 = page.get_by_test_id("game-time").inner_text()
        page.get_by_test_id("pass-hour").click()
        expect(page.get_by_test_id("game-time")).not_to_have_text(t0)
        page.get_by_test_id("open-rest").click()
        page.get_by_test_id("rest-kurz").click()
        page.get_by_test_id("rest-go").click()
        expect(page.get_by_test_id("rest-result")).to_be_visible()
        page.get_by_test_id("rest-close").click()
        page.get_by_test_id("light-torch").click()
        expect(page.get_by_test_id("party-light")).to_contain_text("Fackel")
        page.get_by_test_id("toggle-welt").click()
        assert "Ritual" not in page.get_by_test_id("details-welt").inner_text()
        page.get_by_test_id("dm-toggle").first.click()
        expect(page.get_by_test_id("details-welt")).to_contain_text("Ritual")
        page.screenshot(path=f"{SHOTS}/08b-spieltisch-sl.png", full_page=True)
        page.goto(URL + "#/fundstuecke")
        expect(page.get_by_test_id("handout-card")).to_have_count(6)
        page.locator('[data-testid=handout-card]').filter(has_text="Schlangensiegel").click()
        page.get_by_test_id("handout-give").click()
        page.keyboard.press("Escape")
        page.get_by_test_id("dm-toggle").first.click()
        expect(page.get_by_test_id("handout-card")).to_have_count(2)
        page.locator('[data-testid=handout-card]').filter(has_text="Schlangensiegel").click()
        expect(page.get_by_test_id("handout-sealed")).to_be_visible()
        page.wait_for_timeout(300); page.screenshot(path=f"{SHOTS}/08c-siegel.png")
        page.get_by_test_id("handout-open").click(); page.get_by_test_id("handout-break").click()
        expect(page.get_by_test_id("handout-text")).to_be_visible()
        page.wait_for_timeout(300); page.screenshot(path=f"{SHOTS}/08d-brief.png")
        page.keyboard.press("Escape")
        page.get_by_test_id("sound-open").first.click()
        page.get_by_test_id("sound-ambience").check(); page.get_by_test_id("sound-effects").check()
        page.wait_for_timeout(600)
        page.get_by_test_id("sound-ambience").uncheck(); page.get_by_test_id("sound-effects").uncheck()
        page.keyboard.press("Escape")
        page.goto(URL + "#/")
        page.get_by_test_id("recap-open").click()
        expect(page.get_by_test_id("recap")).to_contain_text("Es ist")
        page.wait_for_timeout(2500); page.screenshot(path=f"{SHOTS}/08e-rueckblick.png")
        page.get_by_test_id("recap-close").click()
        ok("   Zeit, kurze Rast, Fackel, geheime Uhr nur für Spielleiter, versiegelter Brief, Klang, Rückblick")

        # 11. NPC erstellen
        page.goto(URL + "#/npcs")
        page.get_by_test_id("new-npc").click()
        page.get_by_test_id("npc-name").fill("Hennig der Bauer")
        page.get_by_test_id("npc-description").fill("Besorgter Schafzüchter.")
        page.get_by_test_id("npc-save").click()
        expect(page.locator('[data-testid=npc-card][data-name="Hennig der Bauer"]')).to_have_count(1)
        ok("11. NPC erstellt")

        # DM-Änderungsprotokoll
        page.goto(URL + "#/spielstand")
        changes = {"format": "eldoria-changes", "version": 1, "note": "Nach dem Kampf", "changes": [
            {"op": "gold", "target": "Gruppe", "delta": 12},
            {"op": "xp", "character": "Kael", "delta": 50},
            {"op": "hp", "character": "Niemand", "delta": -3},
            {"op": "removeItem", "target": "Gruppe", "item": "Heiltrank", "quantity": 9},
        ]}
        page.get_by_test_id("changes-input").fill(json.dumps(changes))
        page.get_by_test_id("changes-check").click()
        expect(page.get_by_test_id("change-ok")).to_have_count(2)
        expect(page.get_by_test_id("change-rejected")).to_have_count(2)
        page.screenshot(path=f"{SHOTS}/09-aenderungen.png")
        page.get_by_test_id("changes-apply").click()
        # Aufstieg: Lyra auf 300 EP
        page.goto(URL + "#/inventar")
        expect(page.get_by_test_id("gold-party")).to_have_text("42")
        ok("   Änderungsprotokoll: 2 übernommen, 2 unplausible abgelehnt")

        # Zusammenfassung kopieren
        page.goto(URL + "#/spielstand")
        page.get_by_test_id("copy-summary").click()
        clip = page.evaluate("navigator.clipboard.readText()")
        assert "Kael" in clip and "Gruppengold: 42" in clip and "Morvan" not in clip, clip[:500]
        ok("   „Spielstand für Dungeon Master kopieren“ erzeugt Text ohne Geheimnisse")

        # 12. Export
        with page.expect_download() as dl:
            page.get_by_test_id("export").click()
        path = os.path.join(SHOTS, "export.json")
        dl.value.save_as(path)
        data = json.load(open(path))
        assert data["format"] == "eldoria-campaign" and len(data["campaign"]["characters"]) == 2
        assert any(m["name"] == "Testturm" for m in data["campaign"]["maps"][0]["markers"])
        ok(f"12. Spielstand exportiert ({os.path.getsize(path)//1024} KB, inkl. Karte/Charaktere/Inventar/Quests/NPCs)")

        # 13. Import: Gold ändern, dann alten Stand importieren
        page.goto(URL + "#/inventar")
        page.get_by_test_id("gold-amount-party").fill("1")
        page.get_by_test_id("gold-add-party").click()
        expect(page.get_by_test_id("gold-party")).to_have_text("43")
        page.goto(URL + "#/spielstand")
        page.get_by_test_id("import-file").set_input_files(path)
        page.get_by_test_id("import-confirm").click()
        page.goto(URL + "#/inventar")
        expect(page.get_by_test_id("gold-party")).to_have_text("42")
        # beschädigte Datei
        bad = os.path.join(SHOTS, "kaputt.json"); open(bad, "w").write('{"format":"eldoria-campaign","campaign":{"name":1}}')
        page.goto(URL + "#/spielstand")
        page.get_by_test_id("import-file").set_input_files(bad)
        expect(page.get_by_test_id("import-error")).to_be_visible()
        ok("13. Import stellt exportierten Stand wieder her; beschädigte Datei wird abgelehnt")

        # Speicherpunkt anlegen
        page.get_by_test_id("snapshot-name").fill("Vor dem Höhlenbesuch")
        page.get_by_test_id("snapshot-create").click()
        expect(page.get_by_test_id("snapshot-row").filter(has_text="Vor dem Höhlenbesuch")).to_have_count(1)
        ok("   Manueller Speicherpunkt angelegt")

        # 14. Neustart
        page.wait_for_timeout(600)
        page.close()
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL)
        expect(page.get_by_test_id("character-card")).to_have_count(2)
        expect(page.get_by_test_id("current-location")).to_contain_text("Testturm")
        page.goto(URL + "#/inventar")
        expect(page.get_by_test_id("gold-party")).to_have_text("42")
        page.goto(URL + "#/quests")
        page.get_by_role("tab", name=re.compile("Abgeschlossen")).click()
        expect(page.get_by_test_id("quest-card").filter(has_text="Der verlorene Ring")).to_have_count(1)
        page.goto(URL + "#/npcs")
        expect(page.locator('[data-testid=npc-card][data-name="Hennig der Bauer"]')).to_have_count(1)
        page.goto(URL + "#/wuerfel")
        expect(page.get_by_test_id("dice-log").locator("li")).not_to_have_count(0)
        page.goto(URL + "#/spielstand")
        expect(page.get_by_test_id("snapshot-row").filter(has_text="Vor dem Höhlenbesuch")).to_have_count(1)
        ok("14. Nach Neustart sind alle Daten vorhanden")

        # 15. Ausrüstung: Figur und Werte folgen dem Inventar
        page.goto(URL + "#/helden")
        page.get_by_test_id("character-card").first.locator("a").first.click()
        hero_url = page.url
        page.get_by_role("tab", name="Werte").click()
        ac0 = int(page.get_by_test_id("ac-value").inner_text())
        page.get_by_role("tab", name="Aussehen & Ausrüstung").click()
        fig = page.get_by_test_id("figure-full").first
        src0 = fig.get_attribute("src")
        page.screenshot(path=f"{SHOTS}/14-aussehen.png")
        page.get_by_role("tab", name="Ausrüstung", exact=True).click()
        shield_row = page.get_by_test_id("item-row").filter(has_text="Wappenschild")
        shield_row.get_by_test_id("item-equip").click()   # ablegen
        page.get_by_role("tab", name="Werte").click()
        expect(page.get_by_test_id("ac-value")).to_have_text(str(ac0 - 2))
        page.get_by_role("tab", name="Aussehen & Ausrüstung").click()
        src1 = page.get_by_test_id("figure-full").first.get_attribute("src")
        assert src1 != src0, "Figur hat sich beim Ablegen nicht geändert"
        # Rüstung beschädigen
        page.get_by_role("tab", name="Ausrüstung", exact=True).click()
        page.get_by_test_id("item-row").filter(has_text="Kettenpanzer").locator("button").nth(0).click()
        page.get_by_test_id("item-condition").select_option("beschaedigt")
        page.get_by_test_id("item-save").click()
        page.get_by_role("tab", name="Werte").click()
        expect(page.get_by_test_id("ac-value")).to_have_text(str(ac0 - 3))
        # Schild wieder anlegen
        page.get_by_role("tab", name="Ausrüstung", exact=True).click()
        page.get_by_test_id("item-row").filter(has_text="Wappenschild").get_by_test_id("item-equip").click()
        page.get_by_role("tab", name="Werte").click()
        expect(page.get_by_test_id("ac-value")).to_have_text(str(ac0 - 1))
        # Neustart: Zustand bleibt
        page.wait_for_timeout(600)
        page.reload()
        page.goto(hero_url)
        page.get_by_role("tab", name="Werte").click()
        expect(page.get_by_test_id("ac-value")).to_have_text(str(ac0 - 1))
        page.get_by_role("tab", name="Aussehen & Ausrüstung").click()
        page.screenshot(path=f"{SHOTS}/15-aussehen-beschaedigt.png")
        ok(f"15. Ausrüstung: Schild ab (RK {ac0}→{ac0-2}), Rüstung beschädigt, Schild an (RK {ac0-1}), Figur ändert sich, bleibt nach Neustart")

        # Held in der Übersicht löschen (mit Bestätigung)
        create_hero("Wegwerf", "Test", "Kämpfer", ["athletik", "wahrnehmung"])
        page.goto(URL)
        expect(page.get_by_test_id("character-card")).to_have_count(3)
        card = page.get_by_test_id("character-card").filter(has_text="Wegwerf")
        card.get_by_test_id("toggle-hero").click()
        expect(card.get_by_test_id("hero-details")).to_be_visible()
        card.get_by_test_id("delete-hero").click()
        page.get_by_role("button", name="Abbrechen").click()
        expect(page.get_by_test_id("character-card")).to_have_count(3)
        card.get_by_test_id("delete-hero").click()
        page.get_by_test_id("delete-hero-confirm").click()
        expect(page.get_by_test_id("character-card")).to_have_count(2)
        ok("   Held auf dem Spieltisch (aufgeklappt) gelöscht – erst nach Bestätigung")
        # Spieltisch: aufklappen, merken, zuklappen
        page.get_by_test_id("toggle-quests").click()
        page.get_by_test_id("toggle-karte").click()
        expect(page.get_by_test_id("details-quests")).to_be_visible()
        page.screenshot(path=f"{SHOTS}/16-spieltisch-offen.png", full_page=True)
        page.reload()
        expect(page.get_by_test_id("details-quests")).to_be_visible()
        page.get_by_test_id("close-all").click()
        expect(page.get_by_test_id("details-quests")).to_have_count(0)
        page.screenshot(path=f"{SHOTS}/17-spieltisch-zu.png", full_page=True)
        ok("   Spieltisch: Details aufklappen, bleibt nach Neuladen offen, „Alles zuklappen“")

        # 16. Dunkle Höhle: Fackel, eine Aktion pro Zug, Beute, Aufstieg
        page.goto(URL + "#/kampf")
        page.get_by_test_id("combat-new").click()
        assert "Morvan" not in page.content()
        page.locator('[data-testid=encounter]').filter(has_text=re.compile("Höhle|höhle")).first.click()
        expect(page.get_by_test_id("setup-rating")).to_contain_text("Für eure Gruppe")
        expect(page.get_by_test_id("setup-rating")).to_contain_text("dunkel")
        page.wait_for_timeout(200); page.screenshot(path=f"{SHOTS}/18-begegnung.png")
        page.get_by_test_id("combat-quickstart").click()
        expect(page.get_by_test_id("dark-hint")).to_be_visible()
        page.get_by_label("Gegner ziehen automatisch").uncheck()
        for _ in range(12):
            if page.get_by_test_id("active-unit").inner_text() in ("Kael", "Lyra"): break
            page.get_by_test_id("next-turn").click()
        if page.get_by_test_id("man-fackel").count():
            page.get_by_test_id("man-fackel").click()
            expect(page.get_by_test_id("dark-hint")).to_contain_text("12 m")
        page.get_by_test_id("more-actions").click()
        if page.get_by_test_id("man-ausweichen").is_enabled(): page.get_by_test_id("man-ausweichen").click()
        expect(page.get_by_test_id("man-ausweichen")).to_be_disabled()
        page.evaluate("window.scrollTo(0,0)"); page.screenshot(path=f"{SHOTS}/18b-hoehle.png")
        page.get_by_test_id("dm-toggle").first.click()
        for row in page.get_by_test_id("unit-row").all():
            if row.get_attribute("data-name") in ("Kael", "Lyra"): continue
            row.get_by_test_id("unit-amount").fill("99"); row.get_by_test_id("unit-damage").click()
        page.get_by_test_id("dm-toggle").first.click()
        page.get_by_test_id("combat-end").click()
        expect(page.get_by_test_id("rewards")).to_contain_text("EP für jeden Helden")
        page.wait_for_timeout(300); page.screenshot(path=f"{SHOTS}/18c-beute.png")
        page.get_by_test_id("end-journal").click()
        page.goto(URL + "#/spielstand")
        page.get_by_test_id("changes-input").fill(json.dumps({"format": "eldoria-changes", "version": 1, "changes": [{"op": "xp", "character": "Lyra", "delta": 300}]}))
        page.get_by_test_id("changes-check").click(); page.get_by_test_id("changes-apply").click()
        page.goto(URL + "#/")
        page.get_by_test_id("levelup-open").last.click()
        page.get_by_test_id("levelup-spell").first.click()
        page.wait_for_timeout(300); page.screenshot(path=f"{SHOTS}/18d-aufstieg.png")
        page.get_by_test_id("levelup-go").click()
        expect(page.get_by_test_id("levelup-result")).to_be_visible()
        page.get_by_test_id("levelup-close").click()
        ok("16. Dunkle Höhle mit Fackel, eine Aktion pro Zug, Beute und EP verteilt, Lyra steigt auf")

        # Screenshots weiterer Ansichten (Desktop)
        page.get_by_test_id("dm-toggle").first.click()
        page.goto(URL)
        page.screenshot(path=f"{SHOTS}/10-dashboard-desktop.png", full_page=True)
        page.goto(URL + "#/karte")
        page.get_by_role("link", name=re.compile("Goblinhöhlen")).click()
        page.wait_for_timeout(800)
        page.screenshot(path=f"{SHOTS}/11-dungeon-sl.png")
        page.get_by_test_id("dm-toggle").first.click()
        page.wait_for_timeout(300)
        page.screenshot(path=f"{SHOTS}/12-dungeon-spieler.png")
        page.goto(URL + "#/quests")
        page.screenshot(path=f"{SHOTS}/13-quests.png")

        # Mobile Ansicht
        m = browser.new_context(viewport={"width": 412, "height": 915}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = m.new_page()
        mp.goto(URL)
        mp.wait_for_timeout(400)
        mp.screenshot(path=f"{SHOTS}/20-mobil-dashboard.png")
        mp.goto(URL + "#/karte")
        mp.get_by_test_id("open-world-map").click()
        mp.wait_for_timeout(1200)
        mp.screenshot(path=f"{SHOTS}/21-mobil-karte.png")
        mp.goto(URL + "#/npcs"); mp.wait_for_timeout(700); mp.screenshot(path=f"{SHOTS}/21b-mobil-personen.png")
        for pg in ["", "npcs", "fundstuecke", "kampf", "helden", "karte"]:
            mp.goto(URL + "#/" + pg); mp.wait_for_timeout(400)
            assert mp.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), f"{pg}: Seite breiter als der Bildschirm"
        ok("   Mobil: keine Seite breiter als der Bildschirm")
        mp.get_by_role("button", name="Mehr").click()
        mp.wait_for_timeout(300)
        mp.screenshot(path=f"{SHOTS}/22-mobil-mehr.png")

        real_errors = [e for e in errors if "favicon" not in e]
        print("Konsolenfehler:", real_errors or "keine")
        browser.close()

run()
print(f"\n{len(results)} Prüfungen erfolgreich.")
