using System;

namespace DSP.DataService
{
  /// <summary> направление измерения </summary>
  [Flags]
  public enum AcsDirection
  {
    Vert = 0x01,	// вертикальное
    Horiz = 0x02,	// горизонтальное
    Axial = 0x04,	// осевое
    Horiz2 = 0x08,	// второе горизонтальное
  }

  /// <summary> тип акустической информации </summary>
  public enum AcsType
  {
    Spectr    = 0x01,	// спектр
    Signal    = 0x02,	// сигнал
    Scalar    = 0x03,   // скаляр
    Contour   = 0x04,   // контурная диаграмма
    Rundown   = 0x05,   // разгон-выбег
  }

  /// <summary> режим снятия акустической информации </summary>
  public enum AcsMode
  {
    Ordinary =          1,    // прямой спектр амплитуды
    Rounded =           2,    // спектр амплитуды огибающей
    CImp =              3,    // сигнал+Импульс
    TestC =             4,    // тестовый сигнал
    Standart =          5,    // стандартный (Диамех)
    Harmonic =          6,    // гармоники (Диамех)
    PhaseSpectr =       7,    // фазовый спектр
    Undefined =         8,    // неопознан
    FullSpectr =        9,    // полный спектр

    BearingCondition =  20,   // состояние подшипника
    Vibration =         21,   // вибрация
    Temp =              22,   // температура
    Freq =              23,   // частота вращения
    Phase =             24,   // фаза на частоте вращения, градусы
    Excess =            25,   // эксцесс
    PeakFactor =        26,   // пик-фактор
    ExpectedValue =     27,   // мат.ожидание
    Peak =              28,   // пик
    Scope =             29,   // размах
    ScalHarmonic =      30,   // скалярное значение гармоники
    ContourFalc =       31,   // Контурная диаграмма по опоре
    ContourBases =      32,   // Контурная диаграмма по основанию
    Trend =             33,   // Тенденция парам.
    ClippingCount =     34,   // Параметр превышения
    ClippingEnergy =    35    // Значение превышения
  }

  /// <summary> единицы измерения </summary>
  public enum AcsUnits
  {
    Mv = 0,             // мВ
    Accel = 1,          // ускорение (мм/с2)
    Speed = 2,          // скорость (мм/с)
    Mm = 3,             // перемещение (мм)
    Mkm = 4,            // перемещение (мкм)
    Imp = 5,            // энергетические импульсы (ЕИ -Диамех)
    Misc = 6,           // дополнительные единицы
    G = 7,              // g
    Volt = 8,           // вольт (B)
    Amper = 9,          // ампер (A)
    Watt = 10,          // ватт (Вт)
    C = 11,             // Цельсия (C)
    F = 12,             // Фаренгейт (F)
    Hz = 16,            // Частота вращения (Гц)
    Degree = 17,        // Фаза на частоте вращения (Град)
    AccelPc = 18,       // проценты (м/с2)
    SpeedPc = 19,       // проценты (мм/с)
    ShiftPc = 20,       // проценты (мкм)
    Rpm = 24,           // Частота вращения (об/мин)
    InchSec = 25,       // Дюйм в секунду (in/s)
    //Percent = 26,     // Проценты (%)
    Rad = 27,		// Радианы (рад)
  }

  /// <summary> масштаб </summary>
  public enum AcsScale
  {
    Lin = 0,		// линейный
    Log = 1,		// логарифмический (дБ)
  }

  /// <summary> тип входа прибора </summary>
  public enum AcsInput
  {
    Lin = 0,		// линейный
    Charge = 1,		// зарядовый
    Ap57 = 2,		// AP57
  }

  /// <summary> низко/высокочастотный спектр </summary>
  public enum AcsFreqType
  {
    Low = 0,		// низкочастотный
    High = 1,		// высокочастотный
    Undefined = 2,	// неопределенный
  }

  /// <summary> тип прибора </summary>
  public enum AcsDevType
  {
    FamilyOtd = -4,
    FamilyDiameh = -3,	// семейство ДИАМЕХ
    FamilyPr90 = -2,	// семейство ПРИЗ
    Undefined = -1,	// неопределенный
    File = 0,		// файл
    Pr90 = 1,		// ПР-90
    Vdp1010 = 2,	// ВДП 1010
    Pr200A = 3,		// ПР 200А
    Pr200Ex = 4,	// ПР 200Ех
    KvarcTopaz = 5,	// Кварц, Тораз
    Sk2300 = 6,		// СК 2300
    AudioCard = 7,	// звуковая карта
    Spectr7 = 8,	// Спектр-7
    Adp3101 = 9,        // АДП-3101
    Vm7101 = 10,        // ВМ-7101
    Pr200Ex2K = 11,	// ПР200ех-2К
    Mvp2C = 12,         // MVP-2C Франция
    VibroVision2 = 15,  // Вибро Вижн 2
    Falcon = 16,        // Фалькон
    Onyx = 17,          // Оникс
    Std3300 = 18,       // Виброанализатор STD-3300 ООО «ТД «Технекон»
    Std500 = 21,
    InFile = 100,       // ввод из файла - массив float
  }

  public static class AcsTypesExtensions
  {
    /// <summary> Направление </summary>
    public static string Caption(this AcsDirection direction)
    {
      switch (direction)
      {
        case AcsDirection.Vert:   return "v";
        case AcsDirection.Horiz:  return "h";
        case AcsDirection.Axial:  return "a";
        case AcsDirection.Horiz2: return "н";
        default: return "n";
      }
    }
    
    /// <summary> Тип акустики </summary>
    public static string Caption(this AcsType type)
    {
      switch (type)
      {
        case AcsType.Signal: return "СИГНАЛ";
        case AcsType.Spectr: return "СПЕКТР";
        case AcsType.Scalar: return "ПАРАМЕТР";
        case AcsType.Contour: return "КД";
        case AcsType.Rundown: return "РАЗГОН";
        default: return "Неопознан"; 
      }
    }

    /// <summary> Фильтр огибающей </summary>
    public static string Caption(this AcsMode mode)
    {
      switch (mode)
      {
        case AcsMode.Ordinary:          return "Прям";
        case AcsMode.Rounded:           return "Огиб";
        case AcsMode.CImp:              return "С+Имп";
        case AcsMode.TestC:             return "Тест-С";
        case AcsMode.Standart:          return "Стандартный (Диамех)";
        case AcsMode.Harmonic:          return "Гармоники (Диамех)";
        case AcsMode.PhaseSpectr:       return "Фазовый";
        case AcsMode.Undefined:         return "Неопознан";
        case AcsMode.FullSpectr:        return "Полн";

        case AcsMode.BearingCondition:  return "Деф.подш";
        case AcsMode.Vibration:         return "Вибрация";
        case AcsMode.Temp:              return "Темп.";
        case AcsMode.Freq:              return "Частота";
        case AcsMode.Phase:             return "Фаза";
        case AcsMode.Excess:            return "Эксцесс";
        case AcsMode.PeakFactor:        return "Пик-фактор";
        case AcsMode.ExpectedValue:     return "Мат.ожидание";
        case AcsMode.Peak:              return "Пик";
        case AcsMode.Scope:             return "Размах";
        case AcsMode.ScalHarmonic:      return "Гармоники";
        case AcsMode.ClippingCount:     return "Клип.N";
        case AcsMode.ClippingEnergy:    return "Клип.E";
        default: return "Неопознан";
      }
    }

    /// <summary> Единица измерения </summary>
    public static string ShortCaption(this AcsUnits unit)
    {
      switch (unit)
      {
        case AcsUnits.Mv:     return "[мV]";
        case AcsUnits.Accel:  return "[м/с2]";
        case AcsUnits.Speed:  return "[мм/с]";
        case AcsUnits.Mm:     return "[мм]";
        case AcsUnits.Mkm:    return "[мкм]";
        case AcsUnits.Imp:    return "ЭИ";
        case AcsUnits.Misc:   return "";
        case AcsUnits.G:      return "g";
        default: return "Нет";
      }     
    }

    /// <summary> Единица измерения </summary>
    public static string Caption(this AcsUnits unit)
    {
      switch (unit)
      {
        case AcsUnits.Mv: return "[мV]";
        case AcsUnits.Accel: return "Ускор(м/с2)";
        case AcsUnits.Speed: return "Скор(мм/с)";
        case AcsUnits.Mm: return "Прмщ(мм)";
        case AcsUnits.Mkm: return "Прмщ(мкм)";
        case AcsUnits.Imp: return "Энергетические импульсы(ЭИ)";
        case AcsUnits.Misc: return "";
        case AcsUnits.G: return "g";
        default: return "Нет";
      }
    }

    /// <summary> Тип входа </summary>
    public static string Caption(this AcsInput input)
    {
      switch (input)
      {
        case AcsInput.Lin:    return "Линейный";
        case AcsInput.Charge: return "Зарядовый";
        case AcsInput.Ap57:   return "AP57";
        default: return "";
      }     
    }

    /// <summary> Признак низко- или высокочастотного спектра </summary>
    public static string Caption(this AcsFreqType freqType)
    {
      switch (freqType)
      {
        case AcsFreqType.Low:   return "нч";
        case AcsFreqType.High:  return "вч";
        default: return "";
      }
    }

    /// <summary> Название измерительного прибора </summary>
    public static string Caption(this AcsDevType devType)
    {
      switch (devType)
      {
        case AcsDevType.FamilyOtd:    return "ОргТехДиагн";
        case AcsDevType.FamilyDiameh: return "ДИАМЕХ";
        case AcsDevType.FamilyPr90:   return "ПРИЗ";
        case AcsDevType.Undefined:    return "Не определен";
        case AcsDevType.File:         return "Файл";
        case AcsDevType.Pr90:         return "ПР-90";
        case AcsDevType.Vdp1010:      return "ВДП 1010";
        case AcsDevType.Pr200A:       return "ПР-200А";
        case AcsDevType.Pr200Ex:      return "ПР-200EX";
        case AcsDevType.KvarcTopaz:   return "Кварц,Топаз";
        case AcsDevType.Sk2300:       return "СК2300";
        case AcsDevType.AudioCard:    return "ЗвукПлата";
        case AcsDevType.Spectr7:      return "Спектр-7";
        case AcsDevType.Adp3101:      return "АДП-3101";
        case AcsDevType.Vm7101:       return "ВМ-7101";
        case AcsDevType.Pr200Ex2K:    return "ПР-200EX-2K";
        case AcsDevType.Mvp2C:        return "MVP-2C";
        case AcsDevType.VibroVision2: return "VibroVision2";
        case AcsDevType.Falcon:       return "Фалькон";
        case AcsDevType.Onyx:         return "Оникс";
        case AcsDevType.InFile:       return "ввод из файла - массив float";
        default:                      return "Не определен";
      }    
    }

    /// <summary> Отношение частот сигнала и спектра </summary>
    /// Отношение частоты дискретизации сигнала и максимальной частоты спектра, вычисляемого из этого сигнала
    public static double Freq2Rate(this AcsDevType devType)
    {
      switch(devType)
      {
        case AcsDevType.Mvp2C:
        case AcsDevType.Pr200Ex2K:
        case AcsDevType.KvarcTopaz:
        case AcsDevType.VibroVision2:
        case AcsDevType.Onyx:
        case AcsDevType.Falcon: 
        case AcsDevType.Std3300: return 2.56;
        /*case AcsDevType.FamilyOtd:
        case AcsDevType.FamilyDiameh:
        case AcsDevType.FamilyPr90:
        case AcsDevType.Undefined:
        case AcsDevType.File:
        case AcsDevType.Pr90:
        case AcsDevType.Vdp1010:
        case AcsDevType.Pr200A:
        case AcsDevType.Pr200Ex:
        case AcsDevType.Sk2300:
        case AcsDevType.AudioCard:
        case AcsDevType.Spectr7:
        case AcsDevType.Adp3101:
        case AcsDevType.Vm7101:
        case AcsDevType.InFile:
        */
        default: return 2.5;
      }
    }

    /// <summary>Радиальное направление (в/г)</summary>
    public static bool IsRadial(this AcsDirection dir)
    {
      return (AcsDirection.Vert == dir || AcsDirection.Horiz == dir);
    }

  }
}
