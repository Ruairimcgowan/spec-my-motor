# Sample dealer feeds

Example stock files in the three formats the importer understands. They are fictional
(made-up registrations and VINs, example.com photo links).

Try them against a demo dealer:

```bash
npm run feed:import -- --dealer kestrel-prestige-belfast --file samples/feeds/demo-stock.csv
npm run worker -- --once   # runs the queued decodes and alert matching
```

or upload one at **/admin/feeds**.

`demo-stock.csv` deliberately contains:

- a sold car (`Status = Sold`) → marked sold;
- a Ford → imported, but not sent for paid decoding (brand filter `DECODE_BRANDS`);
- a row with no price → rejected and listed in the run's errors.

Column names are matched automatically for common spellings ("Price", "Reg", "Derivative",
"Features"…). For anything else, set a field mapping on the dealer in the admin area.
