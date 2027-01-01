using System;
using System.IO;
using System.Linq;
using DSP.DataService;

namespace DSP.DspService
{
  public static class AcsSeriesCaptionExtensions
  {
    #region Consts
    #endregion

    #region Methods
    /// <summary> Строковое описание серии </summary>
    public static string Caption(this AcsSeries series)
    {
      return (series.Calculated ? "*" : "") + string.Join(" ", new[]
        {
          series.GetAcoustic().PtNo.ToString("00"),
          ":",
          series.Type.Caption(),
          series.Mode == AcsMode.FullSpectr ? series.FilterFreq>0? " + ":" - " : "",
          series.GetAcoustic().Direction.Caption(),
          series.Type == AcsType.Scalar ? "" : series.Frequency + " Гц",
          series.Mode.Caption(),
          series.Units.Caption(),
          series.Mode == AcsMode.Rounded ? series.FilterFreq.ToString("F1") + " Гц" : "",
        });
    }

    /// <summary> Описание серии в названии файла</summary>
    public static string FileName(this AcsSeries series)
    {
      var caption = string.Join(" ", new[]
        {
          series.GetAcoustic().PtNo.ToString("00"),
          series.Type.Caption(),
          series.GetAcoustic().Direction.Caption(),
          series.Type == AcsType.Scalar ? "" : series.Frequency + " Гц",
          series.Mode.Caption(),
          series.Units.Caption(),
          series.Mode == AcsMode.Rounded ? series.FilterFreq.ToString("F1") + " Гц" : ""
        });
      return string.Format("{0}.txt", Path.GetInvalidFileNameChars().Aggregate(caption, (val, invChar) => val.Replace(invChar, '_')));
    }

    public static string UnitCaption(this AcsSeries series)
    {
      return series.Type == AcsType.Spectr && series.Mode == AcsMode.Rounded 
        ? "%" 
        : series.Units.ShortCaption();
    }

    /// <summary> Строковое описание серии </summary>
    public static string DspCaption(this AcsSeries series)
    {
      var caption = series.Caption();
      return series.History.Count == 0
        ? caption 
        : string.Format("{0}, {1}", caption, string.Join(", ", series.History.Select(i => i.ShortDescr).ToArray()));
      //: String.Format("{0}, \u202E{1}\u202D", caption, String.Join(", ", series.History.Select(i => String.Format("\u202D{0}\u202E", i.ShortDescr)).Reverse().ToArray()));
    }


    public static string Comment(this AcsSeries series)
    {
      var caption = series.Caption();
      return series.Comment == null ? caption : caption + "\n" + series.Comment;
    }

    public static string DspToolTip(this AcsSeries series)
    {
      var caption = series.Caption();
      var comment = series.Comment;
      return series.History.Count == 0
        ? string.Format("{0}\n------------\n{1}", caption, comment)
        : string.Format("{0}\nИсходная акустика: {1}\n{2}\n------------\n{3}",
          caption, series.SourceDescr, string.Join("\n", series.History.Select(i => i.Descr).ToArray()), comment);
    }

    public static string Information(this AcsSeries series)
    {
      return series.GetAcoustic().Information;
    }
    #endregion
  }
}
