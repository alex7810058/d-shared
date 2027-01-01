namespace DSP.DataService
{
  /// <summary> Информация о спектре </summary>
  public class SpectrInfo
  {
    #region Constructors
    // ReSharper disable once UnusedMember.Local
    private SpectrInfo() { }  // для сериализации

    public SpectrInfo(int upperFreq, int length, int numAverages)
    {
      UpperFreq = upperFreq;
      Length = length;
      NumAverages = numAverages;
    }
    #endregion

    #region Properties
    /// <summary> Максимальная частота </summary>
    public int UpperFreq { get; set; }

    /// <summary> Количество отсчетов </summary>
    public int Length { get; set; }

    /// <summary> Количество усреднений </summary>
    public int NumAverages { get; set; }
    #endregion

    #region Methods
    public bool IsRelevant(int upperFreq, int length, int numAverages, int overlap)
    {
      return UpperFreq == upperFreq && Length == length && NumAverages == numAverages;
    }

    public SpectrInfo Copy()
    {
      return new SpectrInfo(UpperFreq, Length, NumAverages);
    }
    #endregion
  }
}
