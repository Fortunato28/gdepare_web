"""Copies the Android app's built-in dictionaries into src/data/*.json, so both apps categorise the same way.
Run after changing them on Android:  python3 tools/port-dictionaries.py [path to the GdePare Android repo]"""
import json, re, sys, os
android = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../GdePare')
src = os.path.join(android, 'app/src/main/java/dev/anton/finance')

# ProductDictionary: `private const val X = "key"` and `X to listOf("stem", ...)`.
pd = open(os.path.join(src, 'autocat/ProductDictionary.kt'), encoding='utf-8').read()
consts = dict(re.findall(r'private const val (\w+) = "([^"]+)"', pd))
body = pd[pd.index('private val entries'):pd.index('/** (stem, exact, key)')]
entries = []
for m in re.finditer(r'(\w+) to listOf\((.*?)\)', body, re.S):
    key = consts[m.group(1)]
    for stem in re.findall(r'"([^"]*)"', m.group(2)):
        entries.append([stem, key])
assert len(entries) > 300, len(entries)

# MerchantCategories: "fragment" to "Starter category name".
mc = open(os.path.join(src, 'wallet/MerchantCategories.kt'), encoding='utf-8').read()
mbody = mc[mc.index('private val dictionary'):mc.index('fun guessName')]
merchants = re.findall(r'"([^"]+)" to "([^"]+)"', mbody)
assert len(merchants) > 80, len(merchants)

out = os.path.join(os.path.dirname(__file__), '../src/data')
json.dump({'source': 'GdePare Android ProductDictionary.kt', 'entries': entries}, open(os.path.join(out, 'product-dictionary.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
json.dump({'source': 'GdePare Android MerchantCategories.kt', 'entries': merchants}, open(os.path.join(out, 'merchant-categories.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(entries), 'product stems,', len(merchants), 'shop names')
