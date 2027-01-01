using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Text;
using DSP.SupportServices;
using Hyper.ComponentModel;
using LinqToDB;
using LinqToDB.Mapping;

namespace DSP.DataService
{
  /// <summary> Информация об акустических данных </summary>
  [TypeDescriptionProvider(typeof(HyperTypeDescriptionProvider))]
  [Table("acoustics")]
  public class Acoustic
  {
    #region Consts
    private const int AcsMask = 0xf0;     // маска
    // типы форматов отсчетов
    private const int AcsByte = 0;	  // 1 байт
    private const int AcsShortint = 0x10; // 2 байта
    private const int AcsWord = 0x20;	  // 2 байта
    private const int AcsInteger = 0x30;  // 2 байта
    #endregion

    #region Fields
    private byte[] _packedData;     // Массив упакованных данных в таблице      
    private double[] _data;          // Отсчеты спектра/сигнала

    #endregion

    #region Data Properties
    /// <summary> Идентификатор записи (PK) </summary>
    [Column("acsid", IsPrimaryKey = true, IsIdentity = true)]
    public int AcsId { set; get; }

    /// <summary> Идентификатор агрегата </summary>
    [Column("unitid")]
    public string UnitId { set; get; }
    
    /// <summary> Комментарии </summary>
    [Column("comment", Configuration = ProviderName.PostgreSQL)]
    [Column("comment", Configuration = ProviderName.SqlServer)]
    [Column("info", Configuration = ProviderName.OracleManaged)]
    public string Comment { get; set; }

    /// <summary> Идентификатор объекта </summary>
    [Column("objectid")]
    public string ObjectId { get; set; }

    /// <summary> Номер точки измерения в пределах агрегата (номер опоры) </summary>
    [Column("ptno")]
    public int PtNo { set; get; }

    /// <summary> Направление измерения (1-вертикальное, 2-горизонтальное, 4-осевое, 8-второе горизонтальное) </summary>
    [Column("direction")]
    public AcsDirection Direction { set; get; }

    /// <summary> Дата и время измерения </summary>
    [Column("mdate")]
    public DateTime Time { set; get; }

    /// <summary> Признак блокировки, = 1 </summary>
    [Column("enabled")]
    public bool Enabled { set; get; }

    /// <summary> Тип (1-спектр, 2-сигнал) </summary>
    [Column("type")]
    public AcsType Type { get; set; }

    /// <summary> Тип спектра </summary>
    [Column("mode", Configuration = ProviderName.PostgreSQL)]
    [Column("mode", Configuration = ProviderName.SqlServer)]
    [Column("mmode", Configuration = ProviderName.OracleManaged)]
    public AcsMode Mode { get; set; }

    /// <summary> Размер реализации </summary>
    [Column("size", Configuration = ProviderName.PostgreSQL)]
    [Column("size", Configuration = ProviderName.SqlServer)]
    [Column("msize", Configuration = ProviderName.OracleManaged)]
    public int Size { get; set; }

    /// <summary> Верхняя частота спектра </summary>
    [Column("upperfreq")]
    public int UpperFreq { get; set; }

    /// <summary> Частота фильтра (только для огибающих) </summary>
    [Column("filterfreq")]
    public float FilterFreq { get; set; }

    /// <summary> Кол-во усреднений </summary>
    [Column("numavg")]
    public int NumAvg { get; set; }

    /// <summary> Признак низко- или высокочастотного спектра (0-нч, 1-вч, 2-если сигнал) </summary>
    [Column("lowhigh")]
    public AcsFreqType LowHigh { get; set; }

    /// <summary> Тип измерителя </summary>
    [Column("devtype")]
    public AcsDevType DevType { get; set; }

    /// <summary> Тип входа прибора (линейный / зарядовый / ...) </summary>
    [Column("input")]
    public AcsInput Input { get; set; }

    /// <summary> Масштаб (линейный / логарифмический) </summary>
    [Column("scale")]
    public AcsScale Scale { get; set; }

    /// <summary> Единицы измерения 
    /// 0–мV, 1-Ускор(м/с2), 2-Скор(мм/с), 3-мм, 
    /// 4-Прмщ(мкм), 5-Энергетические импульсы(ЭИ), 6-Дополнительные единицы, 7-g
    /// </summary>
    [Column("units")]
    public AcsUnits Units { get; set; }

    /// <summary> Вид синхронизации </summary>
    [Column("synch")]
    public int Synch { get; set; }

    /// <summary> Коэффициент усиления  </summary>
    [Column("gaincode")]
    public int GainCode { get; set; }

    /// <summary> Последовательный номер в серии </summary>
    [Column("serno")]
    public int SerNo { get; set; }

    /// <summary> Коэффициент распаковки </summary>
    [Column("sumcoef")]
    public float SumCoef { get; set; }

    /// <summary> Коэффициент распаковки </summary>
    [Column("multcoef")]
    public float MultCoef { get; set; }

    /// <summary> Упакованные данные </summary>
    [Column("packeddata")]
    public byte[] PackedData
    {
      get
      {
        if (null == _data || null != _packedData) return _packedData;
        _packedData = _data.GetBytes4Float();
        DevType = AcsDevType.AudioCard;
        return _packedData;
      }
      set
      {
        _packedData = value;
        _data = null;
      }
    }
    #endregion

    #region Properties
    /// <summary> Прибор сбора данных </summary>
    [NotColumn]
    public string Device { get; set; }

    /// <summary>
    /// Шаг по оси X
    /// </summary>
    [NotColumn]
    public double Step => (Type == AcsType.Signal) 
      ? 1000 / (UpperFreq * DevType.Freq2Rate()) 
      : (Type == AcsType.Spectr) ? UpperFreq / (Data.Length - 1.0) : 1;

    /// <summary> Неупакованные данные для таблицы </summary>
    [NotColumn]
    public double[] Data
    {
      get { return _data ?? (_data = Unpack()); }
      set
      {
        _data = value;
        _packedData = null;
      }
    }

    /// <summary> Строковое представление акустики </summary>
    [NotColumn]
    public string Caption
    {
      get
      {
        const char sep = ' ';
        var sb = new StringBuilder();
        sb.Append(PtNo.ToString("00"));
        sb.Append(sep);
        sb.Append(':');
        sb.Append(sep);
        sb.Append(Type.Caption());
        sb.Append(sep);
        sb.Append(Direction.Caption());
        sb.Append(sep);
        if (Type != AcsType.Scalar) {
          sb.Append(UpperFreq);
          sb.Append(" Гц ");
        }
        sb.Append(Mode.Caption());
        sb.Append(sep);
        sb.Append(Units.Caption());
        if (Mode == AcsMode.Rounded) {
          sb.Append(sep);
          sb.Append(FilterFreq.ToString("F1"));
          sb.Append(" Гц");
        }
        return sb.ToString();
      }
    }

    /// <summary> Информация </summary>
    [NotColumn]
    public string Information
    {
      get
      {
        var sb = new StringBuilder();
        sb.Append("Тип прибора измерения: ");
        sb.AppendLine(DevType.Caption());
        sb.Append("Идентификатор агрегата: ");
        sb.AppendLine(UnitId);
        sb.Append("Тип акустики: ");
        sb.AppendLine(Type.Caption());
        sb.Append("Тип: ");
        sb.AppendLine(Mode.Caption());
        sb.Append("Номер опоры: ");
        sb.AppendLine(PtNo.ToString());
        sb.Append("Направление измерения: ");
        sb.AppendLine(Direction.Caption());
        sb.Append("Верхняя частота: ");
        sb.Append(UpperFreq.ToString());
        sb.AppendLine(" Гц");
        sb.Append("Единица измерения: ");
        sb.AppendLine(Units.Caption());
        sb.Append("Частота фильтра: ");
        sb.AppendLine(FilterFreq.ToString("F1"));
        sb.Append("Длина реализации: ");
        sb.AppendLine(Size.ToString());
        sb.Append("Число усреднений: ");
        sb.AppendLine(NumAvg.ToString());
        sb.Append("Вход: ");
        sb.AppendLine(Input.Caption());
        sb.AppendLine("-----------------------");
        sb.Append("Комментарий: ");
        sb.AppendLine(Comment);
        sb.Append("\nДата: ");
        sb.Append(Time);
        return sb.ToString();
      }
    }
    #endregion 

    #region Methods
    /// <summary> Распаковка данных </summary>
    private double[] Unpack()
    {
      if (_packedData == null) return new double[0];
      if (Type == AcsType.Spectr && DevType == AcsDevType.VibroVision2)
        Size--;
      _data = Type == AcsType.Spectr ? new double[Size + 1] : new double[Size];
      switch (DevType)
      {
        case AcsDevType.Undefined:
        case AcsDevType.File:
        case AcsDevType.FamilyPr90:
        case AcsDevType.Pr90:
        case AcsDevType.Vdp1010:
        case AcsDevType.Pr200A:
        case AcsDevType.Pr200Ex:    // Способ упаковки ПРИЗ - однобайтные отсчеты  
          UnpackPrFamily();
          break;
        case AcsDevType.Falcon:
          UnpackFalcon();
          break;
        case AcsDevType.AudioCard:  // Способ упаковки аудио карты - float
        case AcsDevType.VibroVision2:
        case AcsDevType.Onyx:
        case AcsDevType.Std3300:
        case AcsDevType.Std500:
          UnpackAudioCard();
          break;
        case AcsDevType.Pr200Ex2K:  // ПР200ех-2К с переменной длиной отсчета  
          UnpackPr200Ex2K();
          break;
        case AcsDevType.Mvp2C:
          UnpackMvp2C();
          break;
        case AcsDevType.FamilyDiameh:
        case AcsDevType.KvarcTopaz:
          UnpackDiameh();
          break;
      }
      //копирование последнего отсчета в дополнительный (для завершения диапазона)
      if (Type == AcsType.Spectr) _data[Size] = _data[Size - 1];
      // Для линейного спектра огибающей производится нормирование данных.
      if ((Type == AcsType.Spectr) && (Mode == AcsMode.Rounded))
        Normalize();
      return _data;
    }

    /// <summary> Распаковка ПРИЗ </summary>
    private void UnpackPrFamily()
    {
      Device = "ПРИЗ";
      for (var i = 0; i < Size; i++)
        _data[i] = (_packedData[i] + SumCoef) * MultCoef;
    }

    private void UnpackFalcon()
    {
      Device = "FLOAT"; //?
      _packedData.ToSingles().ToDoubles(0, Size, _ => _data);
      if (Type == AcsType.Spectr && Mode == AcsMode.Rounded)
      {
        _data[0] /= 2.0f;
        _data[1] = 0.0f;
      }
    }

    /// <summary> Распаковка аудиокарты </summary>
    private void UnpackAudioCard()
    {
      Device = "FLOAT";
      _packedData.ToSingles().ToDoubles(0, Size, _ => _data);
    }

    /// <summary> Распаковка Pr200Ex2K </summary>
    private void UnpackPr200Ex2K()
    {
      Device = "ПР200ех-2К";
      switch (Synch & AcsMask) // Код типа отсчета (ПР-200ех двухканальный)
      {
        case AcsByte: //байт без знака
          for (var i = 0; i < Size; i++)
            _data[i] = (_packedData[i] + SumCoef) * MultCoef;
          break;
        case AcsShortint: //байт со знаком
          for (var i = 0; i < Size; i++)
            _data[i] = (_packedData[i] * 2 + SumCoef) * MultCoef;
          break;
        case AcsInteger:
        case AcsWord: //два байта
          var shorts = _packedData.ToInt16();
          var size = Math.Min(Size, shorts.Length);
          for (var i = 0; i < size; i++)
            _data[i] = (shorts[i] + SumCoef) * MultCoef;
          break;
      }
    }

    /// <summary> Распаковка MVP-2C </summary>
    private void UnpackMvp2C()
    {
      Device = "MVP-2C";
      switch (Type)
      {
        case AcsType.Spectr:
          Debug.Assert(_packedData.Length == Size * 2 + 2);
          var ushorts = _packedData.ToUInt16(0, _packedData.Length - 2, sz => new ushort[sz]);
          for (var i = 0; i < Size; i++) 
            _data[i] = MultCoef * Math.Pow(10, ushorts[i] / 2000.0);
          if (Mode == AcsMode.Rounded)
          {
            //спектр огибающей
            _data[0] /= 2.0f;
            _data[1] = 0;
          }
          break;
        case AcsType.Signal:
          Debug.Assert(_packedData.Length == Size * 2);
          var shorts = _packedData.ToInt16();
          for (var i = 0; i < Size; i++)
            _data[i] = shorts[i] * MultCoef;
          break;
        case AcsType.Scalar:
          Debug.Assert(_packedData.Length == Size * 4);
          _packedData.ToSingles().ToDoubles(0, Size, sz => _data);
          break;
      }
    }

    private void UnpackDiameh()
    {
      Device = "Диамех";
      var shorts = _packedData.ToInt16();
      for (var i = 0; i < Size; i++)
        _data[i] = shorts[i] * MultCoef;
    }
    
    /// <summary> Нормализация спектров огибающих </summary>
    private void Normalize()
    {
      // ReSharper disable once CompareOfFloatsByEqualityOperator
      //ТОЛЬКО для линейного масштаба
      if (Scale != AcsScale.Lin || _data.Length <= 0 || _data[0] == 0.0f) return;
      var mFirstValue = _data[0] / 100.0f;
      for (var i = 1; i <= Size; i++)
        _data[i] /= mFirstValue;
      _data[0] = 0.0f;
      if (DevType == AcsDevType.Spectr7 || DevType == AcsDevType.Pr200Ex2K)
        _data[1] = _data[2] = 0.0f;
    }

    public Acoustic Copy(bool withData)
    {
      var copy = new Acoustic
      {
        Comment = Comment,
        DevType = DevType,
        Direction = Direction,
        Enabled = Enabled,
        FilterFreq = FilterFreq,
        GainCode = GainCode,
        Input = Input,
        LowHigh = LowHigh,
        Time = Time,
        Mode = Mode,
        MultCoef = MultCoef,
        NumAvg = NumAvg,
        ObjectId = ObjectId,
        PtNo = PtNo,
        Scale = Scale,
        SerNo = SerNo,
        Size = Size,
        SumCoef = SumCoef,
        Synch = Synch,
        Type = Type,
        UnitId = UnitId,
        Units = Units,
        UpperFreq = UpperFreq,
      };
      if (withData) {
        if (null != _data) {
          copy.Data = new double[_data.Length];
          _data.CopyTo(copy._data, 0);
        }
        else if (null != _packedData) {
          copy.PackedData = new byte[_packedData.Length];
          _packedData.CopyTo(copy._packedData, 0);
        }
      }
      return copy;
    }
    #endregion

    public void SetLimits(float low, float high)
    {
      FilterFreq = low;
      SumCoef = high;
    }
  }
}

