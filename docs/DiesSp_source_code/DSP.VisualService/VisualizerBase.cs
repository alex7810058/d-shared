using System;
using System.Collections.Generic;
using System.Drawing;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;
using DSP.VisualService.Properties;
using Steema.TeeChart;
using Panel = System.Windows.Forms.Panel;

namespace DSP.VisualService
{
  public abstract class VisualizerBase : IVisualizer
  {
    #region Consts
    public const int Sec2Ms = 1000; // перевод секунд в миллисекунды
    #endregion

    #region Fields
    protected AcsSeries[] _series;
    protected ILogger _logger;
    #endregion

    #region Events
    public event EventHandler OnCloseVisualizer;
    #endregion

    #region Constructors
    protected VisualizerBase(ILogger logger)
    {
      _logger = logger;
    }
    #endregion

    #region Properties
    /// <summary> Имя визуализатора </summary>
    public virtual string VName { get { return "Акустики"; } }
    
    /// <summary> Главная панель визуализатора </summary>
    public Panel MainPanel { get { return VisForm.MainPanel; } }
    
    /// <summary> График визуализатора </summary>
    public TChart Chart { get { return VisForm.Chart; } }
    
    /// <summary> Форма визуализатора </summary>
    public VisualizerForm VisForm {get; protected set;}
    
    /// <summary> Признак допустимости входных данных </summary>
    public bool Valid { get; protected set; }
    
    /// <summary> Признак созданного ранее визуализатора </summary>
    public bool Started { get; set; }
    
    /// <summary> Иконка визуализатора </summary>
    public virtual Image Picture { get { return Resources.DefaultIcon; } }
    
    /// <summary> Тип визуализатора по размерности </summary>
    public virtual UnitType UnitType { get { return UnitType.None; } }
    #endregion

    #region Methods
    /// <summary> Запуск визуализатора </summary>
    public virtual void Start(IEnumerable<AcsSeries> seriesList)
    {
      VisForm.ClearSeries();
      if (Validate(seriesList)) {
        Process();
        VisForm.Start();
      }
    }

    /// <summary> Валидация списка акустик на входе </summary>
    public virtual bool Validate(IEnumerable<AcsSeries> seriesList)
    {
      var v = new Validator(VName, seriesList, _logger);
      Valid = v.GetSeriesByTypes(AcsType.Signal, AcsType.Spectr) && v.CheckSameUnits();
      if (Valid) _series = v.Result;
      return Valid;
    }

    /// <summary> Основной процесс визуализатора </summary>
    public virtual void Process()
    {
      VisForm.ClearSeries();
      if (Valid) VisForm.SetSeries(_series);
    }
    #endregion

    #region Event Handlers
    protected void VisualizerForm_OnClosePanel(object sender, EventArgs e)
    {
      Started = false;
      OnCloseVisualizer?.Invoke(this, new EventArgs());
    }

    protected void VisualizerForm_OnFireProcess(object sender, EventArgs e)
    {
      Process();
      VisForm.DrawChart();
      VisForm.ResetZoom();
    }
    #endregion
  }
}
