using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Dew.Math;
using Dew.Math.Units;
using Dew.Signal;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;

namespace DSP.Visualizers
{
  public class BicoherenceVisualizer : VisualizerBase
  {
    #region Consts
    private const string VsName = "Биспектры";
    public const string DataFileName = "Data.SFS";
    public const int OverlappingPercent = 50;
    #endregion

    #region Fields
    #endregion

    #region Constructors
    public BicoherenceVisualizer(Form mainForm, ILogger logger)
      : base(logger)
    {
      VisForm = new BicoherenceForm(mainForm, Resources.Bicoherence);
      VisForm.OnFireProcess += VisualizerForm_OnFireProcess;
      VisForm.PanelClosed += VisualizerForm_OnClosePanel;
    }
    #endregion

    #region Properties
    public override string VName { get { return VsName; } }
    public override Image Picture { get { return Resources.Bicoherence; } }
    #endregion

    #region Methods
    /// <summary> Запуск визуализатора </summary>
    public override bool Validate(IEnumerable<AcsSeries> seriesList)
    {
      var v = new Validator(VName, seriesList, _logger);
      Valid =  v.GetSeriesByType(AcsType.Signal);
      if (Valid) _series = v.Result;
      return Valid;
    }

    /// <summary> Основной процесс визуализатора </summary>
    public override void Process()
    {
      if (!Valid) return;
      WriteDataToFile();
      var signalRead = ((BicoherenceForm)VisForm).SignalRead;
      var biSpectrumAnalyzer = ((BicoherenceForm) VisForm).BiSpectrumAnalyzer;
      var surface = ((BicoherenceForm)VisForm).Surface;
      signalRead.FileName = DataFileName;
      TVec av, bv;
      MtxVec.CreateIt(out av, out bv);
      TMtx aMtx;
      MtxVec.CreateIt(out aMtx);
      try
      {
        biSpectrumAnalyzer.Amplt.SetZero();
        signalRead.RecordPosition = 0; // устанавливаем позицию для курсора
        signalRead.OverlappingPercent = OverlappingPercent;
        biSpectrumAnalyzer.BiAnalyzer.SingleLinesOnly = false;
        biSpectrumAnalyzer.ResetAveraging();
        while (biSpectrumAnalyzer.Pull() != TPipeState.pipeEnd)
        {
        }
        biSpectrumAnalyzer.BiAnalyzer.Update(); //compute bicoherence
        surface.Clear();
        surface.IrregularGrid = true;
        for (var i = 0; i < biSpectrumAnalyzer.Length / 2; i++)
        {
          biSpectrumAnalyzer.BiAnalyzer.Frequency = i * biSpectrumAnalyzer.HzRes;
          biSpectrumAnalyzer.BiAnalyzer.DecodeBispectrumMatrix(av); // запрос строки из биспектральной матрицы
          for (var j = 0; j < biSpectrumAnalyzer.Length; j++)
            // ReSharper disable once CompareOfFloatsByEqualityOperator
            if (av[j] != 0)
              surface.Add(i * biSpectrumAnalyzer.HzRes, av[j], j * biSpectrumAnalyzer.HzRes);
        }
        Chart.Series.Add(surface);
      }
      finally
      {
        MtxVec.FreeIt(ref av, ref bv);
        MtxVec.FreeIt(ref aMtx);
      }
    }

    /// <summary> Запись файла с акустическими данными </summary>
    private void WriteDataToFile()
    {
      var series = _series[0];
      using (var sw = new StreamWriter(DataFileName))
      {
        var count = series.YValues.Length;
        sw.WriteLine(count);
        sw.WriteLine(count / (series.Frequency * series.DevType.Freq2Rate()));
        sw.WriteLine();
        for (var i = 0; i < count; ++i)
          sw.WriteLine(series.YValues[i]);
      }
    }
    #endregion
  }
}