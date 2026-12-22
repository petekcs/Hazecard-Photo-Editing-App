'use strict';
/* "Country:City lat lon, ..." for naming the nearest city offline. */
const CITY_DATA = `UK:London 51.507 -0.128,Birmingham 52.486 -1.890,Manchester 53.481 -2.242,Liverpool 53.408 -2.992,Leeds 53.801 -1.549,Sheffield 53.381 -1.470,Bristol 51.454 -2.588,Newcastle 54.978 -1.618,Nottingham 52.954 -1.158,Leicester 52.637 -1.140,Coventry 52.407 -1.512,Bradford 53.796 -1.759,Stoke-on-Trent 53.003 -2.180,Southampton 50.910 -1.404,Portsmouth 50.820 -1.088,Brighton 50.822 -0.137,Oxford 51.752 -1.258,Cambridge 52.205 0.122,Reading 51.454 -0.978,Milton Keynes 52.041 -0.759,Luton 51.879 -0.418,Norwich 52.630 1.297,Ipswich 52.059 1.155,Exeter 50.718 -3.534,Plymouth 50.376 -4.143,Bath 51.381 -2.359,York 53.960 -1.082,Hull 53.746 -0.336,Sunderland 54.906 -1.381,Middlesbrough 54.574 -1.235,Derby 52.922 -1.475,Lincoln 53.231 -0.541,Canterbury 51.280 1.079,Dover 51.129 1.309,Bournemouth 50.719 -1.881,Swindon 51.556 -1.780,Gloucester 51.864 -2.245,Worcester 52.193 -2.221,Chester 53.193 -2.893,Preston 53.763 -2.703,Blackpool 53.817 -3.036,Lancaster 54.047 -2.801,Carlisle 54.892 -2.933,Kendal 54.328 -2.746,Keswick 54.601 -3.135,Scarborough 54.280 -0.400,Whitby 54.486 -0.615,St Ives 50.211 -5.480,Penzance 50.119 -5.537,Truro 50.263 -5.051,Guildford 51.236 -0.570,Maidstone 51.272 0.529,Southend 51.538 0.711,Colchester 51.889 0.904,Peterborough 52.573 -0.241,Northampton 52.240 -0.903,Windsor 51.484 -0.604,Stratford-upon-Avon 52.192 -1.708,Edinburgh 55.953 -3.188,Glasgow 55.864 -4.252,Aberdeen 57.150 -2.094,Dundee 56.462 -2.971,Inverness 57.478 -4.224,Stirling 56.117 -3.937,Fort William 56.820 -5.105,Portree 57.413 -6.196,Cardiff 51.481 -3.179,Swansea 51.621 -3.944,Aberystwyth 52.415 -4.083,Bangor 53.228 -4.129,Belfast 54.597 -5.930
;Ireland:Dublin 53.350 -6.260,Cork 51.899 -8.476,Galway 53.271 -9.049,Limerick 52.668 -8.627
;France:Paris 48.857 2.352,Marseille 43.296 5.370,Lyon 45.764 4.836,Toulouse 43.605 1.444,Nice 43.710 7.262,Nantes 47.218 -1.554,Strasbourg 48.573 7.752,Bordeaux 44.838 -0.579,Lille 50.629 3.057,Calais 50.951 1.859,Chamonix 45.924 6.869
;Spain:Madrid 40.417 -3.704,Barcelona 41.387 2.170,Valencia 39.470 -0.376,Seville 37.389 -5.984,Malaga 36.721 -4.421,Bilbao 43.263 -2.935,Palma 39.570 2.650,Alicante 38.345 -0.481,Granada 37.177 -3.599,Santa Cruz de Tenerife 28.464 -16.252,Las Palmas 28.124 -15.430
;Portugal:Lisbon 38.722 -9.139,Porto 41.158 -8.629,Faro 37.019 -7.930,Funchal 32.667 -16.924
;Italy:Rome 41.903 12.496,Milan 45.464 9.190,Naples 40.852 14.268,Turin 45.070 7.687,Florence 43.770 11.256,Venice 45.440 12.316,Bologna 44.494 11.343,Verona 45.438 10.992,Genoa 44.406 8.946,Palermo 38.116 13.361,Catania 37.502 15.087,Bari 41.117 16.872,Pisa 43.723 10.402
;Germany:Berlin 52.520 13.405,Hamburg 53.551 9.994,Munich 48.135 11.582,Cologne 50.938 6.960,Frankfurt 50.110 8.682,Stuttgart 48.776 9.183,Düsseldorf 51.228 6.773,Leipzig 51.340 12.375,Dresden 51.050 13.737,Nuremberg 49.452 11.077,Hanover 52.376 9.732,Bremen 53.079 8.802
;Netherlands:Amsterdam 52.368 4.904,Rotterdam 51.924 4.478,The Hague 52.070 4.300,Utrecht 52.091 5.122
;Belgium:Brussels 50.850 4.352,Antwerp 51.219 4.402,Bruges 51.209 3.225,Ghent 51.054 3.725
;Switzerland:Zurich 47.377 8.542,Geneva 46.204 6.143,Basel 47.560 7.589,Bern 46.948 7.447,Lucerne 47.050 8.309,Interlaken 46.686 7.863,Zermatt 46.021 7.749
;Austria:Vienna 48.208 16.374,Salzburg 47.810 13.055,Innsbruck 47.269 11.404,Graz 47.071 15.440,Linz 48.306 14.286,Hallstatt 47.562 13.649
;Czechia:Prague 50.076 14.438,Brno 49.195 16.608,Ostrava 49.821 18.263,Plzeň 49.738 13.374,Liberec 50.767 15.056,Olomouc 49.594 17.251,Český Krumlov 48.811 14.315,Karlovy Vary 50.232 12.871,České Budějovice 48.975 14.480,Hradec Králové 50.210 15.833,Pardubice 50.034 15.781,Zlín 49.224 17.663
;Slovakia:Bratislava 48.149 17.107,Košice 48.716 21.261,Žilina 49.223 18.739,Poprad 49.059 20.298,Banská Bystrica 48.736 19.146,Nitra 48.309 18.087
;Hungary:Budapest 47.498 19.040,Debrecen 47.532 21.624,Szeged 46.253 20.141,Pécs 46.073 18.232,Győr 47.688 17.635,Miskolc 48.103 20.778,Eger 47.903 20.377,Siófok 46.904 18.058
;Poland:Warsaw 52.230 21.012,Kraków 50.065 19.945,Wrocław 51.108 17.038,Gdańsk 54.352 18.646,Poznań 52.406 16.925,Łódź 51.759 19.456,Katowice 50.265 19.024,Zakopane 49.299 19.950
;Denmark:Copenhagen 55.676 12.568,Aarhus 56.163 10.204
;Sweden:Stockholm 59.329 18.069,Gothenburg 57.709 11.975,Malmö 55.605 13.004
;Norway:Oslo 59.914 10.752,Bergen 60.391 5.322,Tromsø 69.649 18.956
;Finland:Helsinki 60.170 24.938,Rovaniemi 66.504 25.729
;Iceland:Reykjavík 64.147 -21.943
;Estonia:Tallinn 59.437 24.754
;Latvia:Riga 56.950 24.105
;Lithuania:Vilnius 54.687 25.280
;Ukraine:Kyiv 50.450 30.523,Lviv 49.840 24.030
;Romania:Bucharest 44.427 26.103,Cluj-Napoca 46.771 23.624,Brașov 45.658 25.601
;Bulgaria:Sofia 42.698 23.322,Plovdiv 42.136 24.745,Varna 43.214 27.915
;Serbia:Belgrade 44.787 20.449
;Croatia:Zagreb 45.815 15.982,Split 43.508 16.440,Dubrovnik 42.651 18.094
;Slovenia:Ljubljana 46.057 14.506,Bled 46.368 14.114
;Greece:Athens 37.984 23.728,Thessaloniki 40.640 22.944,Heraklion 35.339 25.144,Santorini 36.417 25.432
;Malta:Valletta 35.899 14.514
;Cyprus:Nicosia 35.186 33.382
;Turkey:Istanbul 41.008 28.978,Ankara 39.934 32.860,Antalya 36.897 30.713
;USA:New York 40.713 -74.006,Los Angeles 34.052 -118.244,San Francisco 37.775 -122.419,Chicago 41.878 -87.630,Miami 25.762 -80.192,Boston 42.360 -71.059,Washington DC 38.907 -77.037,Seattle 47.606 -122.332,Las Vegas 36.170 -115.140,Austin 30.267 -97.743,Denver 39.739 -104.990,New Orleans 29.951 -90.072,Honolulu 21.307 -157.858
;Canada:Toronto 43.653 -79.383,Vancouver 49.283 -123.121,Montreal 45.502 -73.567
;Mexico:Mexico City 19.433 -99.133,Cancún 21.161 -86.852
;Brazil:Rio de Janeiro -22.907 -43.173,São Paulo -23.551 -46.633
;Argentina:Buenos Aires -34.604 -58.382
;Peru:Lima -12.046 -77.043,Cusco -13.532 -71.967
;Morocco:Marrakesh 31.630 -7.981
;Egypt:Cairo 30.044 31.236
;South Africa:Cape Town -33.925 18.424,Johannesburg -26.204 28.047
;Kenya:Nairobi -1.292 36.822
;UAE:Dubai 25.205 55.271,Abu Dhabi 24.454 54.377
;Israel:Tel Aviv 32.085 34.782
;India:Delhi 28.614 77.209,Mumbai 19.076 72.878,Bengaluru 12.972 77.595
;Thailand:Bangkok 13.756 100.502,Phuket 7.880 98.398,Chiang Mai 18.788 98.985
;Vietnam:Hanoi 21.028 105.834,Ho Chi Minh City 10.823 106.630
;Singapore:Singapore 1.352 103.820
;Indonesia:Denpasar -8.650 115.217,Jakarta -6.208 106.846
;Japan:Tokyo 35.676 139.650,Kyoto 35.012 135.768,Osaka 34.694 135.502
;South Korea:Seoul 37.566 126.978
;China:Beijing 39.904 116.407,Shanghai 31.230 121.474,Hong Kong 22.319 114.169
;Australia:Sydney -33.869 151.209,Melbourne -37.814 144.963,Brisbane -27.470 153.025,Perth -31.950 115.860
;New Zealand:Auckland -36.848 174.763,Queenstown -45.031 168.663`;
