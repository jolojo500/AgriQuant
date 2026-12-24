import requests
from pydantic import BaseModel
from etl.transform_config import START_YEAR
from datetime import date


# Minas Gerais coord, big coffee regeion of Brazil
LAT = -19.9
LON = -43.9

#Pydantic models
#defines valid weather records
class WeatherRecord(BaseModel):
    # None = the source has no value for that day yet. Never fake a 0.0 here:
    # 0mm of rain / 0 degrees are real measurements, "not published yet" is not.
    date: date
    rainfall_mm: float | None
    temp_max: float | None
    temp_min: float | None

class WeatherResponse(BaseModel):
    region: str
    lat: float
    lon: float
    records: list[WeatherRecord]

class NasaRecord(BaseModel): # Highly archaic stuff, no null vlaues but -999.0 and LATE replies
    # None = NASA hasn't published that day yet (it answers -999). The recent
    # days of every request are always like that, solar lags the most (~a week).
    date: date
    solar_radiation: float | None  # MJ/m²/day, solar energy received that day
    humidity: float | None         # %, relative humidity
    wind_speed: float | None       # m/s

class NasaResponse(BaseModel):
    region: str
    lat: float
    lon: float
    records: list[NasaRecord]




def fetch_raw_weather(lat: float, lon: float, start_date: str = f"{START_YEAR}-01-01", end_date: str | None = None) -> dict:
    end_date = end_date or str(date.today())
    url = "https://archive-api.open-meteo.com/v1/archive"

    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": start_date,
        "end_date": end_date,
        "daily": [
            "precipitation_sum",
            "temperature_2m_max",
            "temperature_2m_min",
        ],
        "timezone": "America/Sao_Paulo",
    }

    response = requests.get(url, params=params, timeout=60)
    response.raise_for_status()  # proper crash if err
    return response.json()

def parse_weather(raw: dict, region: str) -> WeatherResponse:
    daily = raw["daily"]

    records = [
        WeatherRecord(
            date=d,
            rainfall_mm=rain,  # stays None when Open-Meteo has nothing yet, load.py skips those days
            temp_max=tmax,
            temp_min=tmin,
        ) #zip takes multiple lists and gives tuple by grouping by index. Ex: 
                #zip(["2020-01-01", "2020-01-02"], [0.9, 5.8], [29.1, 25.2])
                #returns: ("2020-01-01", 0.9, 29.1) puis ("2020-01-02", 5.8, 25.2)
        for d, rain, tmax, tmin in zip( #the vars are initialised here, weird but see below
            daily["time"],
            daily["precipitation_sum"],
            daily["temperature_2m_max"],
            daily["temperature_2m_min"],
        )
    ] #neat trick, basically does record=[] and then a for loop which does recors.append with every initated obj

    return WeatherResponse(
        region=region,
        lat=raw["latitude"],
        lon=raw["longitude"],
        records=records,
    )


def fetch_raw_nasa(lat: float, lon: float, start: str = f"{START_YEAR}0101", end: str | None = None) -> dict:
    end = end or date.today().strftime("%Y%m%d")
    url="https://power.larc.nasa.gov/api/temporal/daily/point" #could do area but annoying
    params = {
        "parameters": "ALLSKY_SFC_SW_DWN,RH2M,WS2M",
         #aka 'parameters': {'ALLSKY_SFC_SW_DWN': {'units': 'MJ/m^2/day', 'longname': 'All Sky Surface Shortwave Downward Irradiance'}, 'RH2M': {'units': '%', 'longname': 'Relative Humidity at 2 Meters'}, 'WS2M': {'units': 'm/s', 'longname': 'Wind Speed at 2 Meters'}}
        "community": "AG",          # Agriculture profile, optimised for crops
        "longitude": lon,
        "latitude": lat,
        "start": start,        # NASA wants YYYYMMDD format with no dashes (-)
        "end": end,
        "format": "JSON",
    }
    response = requests.get(url, params=params, timeout=120)
    response.raise_for_status()
    return response.json()

def _nasa_value(v: float) -> float | None:
    """
    -999 is NASA's "no data yet". It used to be stored as 0.0, which silently
    zeroed solar/humidity/wind for every day fetched by the daily job (it only
    ever asks for the newest days, exactly the ones NASA hasn't published).
    """
    return None if v is None or v <= -990 else v


def parse_nasa(raw: dict, region: str) -> NasaResponse:
    # NASA has diff structure from Open-Meteo
    # raw["properties"]["parameter"]["ALLSKY_SFC_SW_DWN"] = {"20200101": 12.3, ...} aka each params gives you a date and their data
    params = raw["properties"]["parameter"]
    solar = params["ALLSKY_SFC_SW_DWN"]
    humidity = params["RH2M"]
    wind = params["WS2M"]

    records = [
        NasaRecord(
            date = date(int(d[:4]), int(d[4:6]), int(d[6:])), #convert format
            solar_radiation = _nasa_value(solar[d]),
            humidity = _nasa_value(humidity[d]),
            wind_speed = _nasa_value(wind[d]),
        )
        for d in solar.keys()
    ]
    return NasaResponse(
        region=region,
        lat=raw["geometry"]["coordinates"][1],
        lon=raw["geometry"]["coordinates"][0],
        records=records,
    )

if __name__ == "__main__":
    choice = input("Test (1) Open-Meteo or (2) NASA POWER ? ")
    
    if choice == "1":

        raw = fetch_raw_weather(LAT, LON)
        weather = parse_weather(raw, region="minas_gerais")

        print(f"Region : {weather.region}")
        print(f"Days : {len(weather.records)}")
        print(f"First save : {weather.records[0]}")
        print(f"Last save : {weather.records[-1]}")
    elif choice == "2":
        raw = fetch_raw_nasa(LAT, LON)
        print(raw)
        result = parse_nasa(raw, region="minas_gerais")
        print(f"Region : {result.region}")
        print(f"Days : {len(result.records)}")
        print(f"First save : {result.records[0]}")
        print(f"Last save : {result.records[-1]}")