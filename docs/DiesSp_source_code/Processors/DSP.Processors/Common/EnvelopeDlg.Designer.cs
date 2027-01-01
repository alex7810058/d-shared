namespace DSP.Processors.Common
{
  partial class EnvelopeDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.Windows.Forms.Label labelFilterFreq;
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      this.numBandPassFreq = new System.Windows.Forms.NumericUpDown();
      this.labelBandFilterOrder = new System.Windows.Forms.Label();
      this.numBandFilterOrder = new System.Windows.Forms.NumericUpDown();
      this.chbCenter = new System.Windows.Forms.CheckBox();
      this.cbBandPassFreq = new System.Windows.Forms.ComboBox();
      labelFilterFreq = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.numBandPassFreq)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numBandFilterOrder)).BeginInit();
      this.SuspendLayout();
      // 
      // labelFilterFreq
      // 
      labelFilterFreq.AutoSize = true;
      labelFilterFreq.Location = new System.Drawing.Point(106, 61);
      labelFilterFreq.Name = "labelFilterFreq";
      labelFilterFreq.Size = new System.Drawing.Size(68, 13);
      labelFilterFreq.TabIndex = 3;
      labelFilterFreq.Text = "Фильтр, Гц:";
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 88);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 7;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 88);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 6;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // numBandPassFreq
      // 
      this.numBandPassFreq.Increment = new decimal(new int[] {
            500,
            0,
            0,
            0});
      this.numBandPassFreq.Location = new System.Drawing.Point(177, 59);
      this.numBandPassFreq.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numBandPassFreq.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numBandPassFreq.Name = "numBandPassFreq";
      this.numBandPassFreq.Size = new System.Drawing.Size(52, 20);
      this.numBandPassFreq.TabIndex = 4;
      this.numBandPassFreq.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // labelBandFilterOrder
      // 
      this.labelBandFilterOrder.AutoSize = true;
      this.labelBandFilterOrder.Location = new System.Drawing.Point(12, 35);
      this.labelBandFilterOrder.Name = "labelBandFilterOrder";
      this.labelBandFilterOrder.Size = new System.Drawing.Size(162, 13);
      this.labelBandFilterOrder.TabIndex = 1;
      this.labelBandFilterOrder.Text = "Порядок полосового фильтра:";
      // 
      // numBandFilterOrder
      // 
      this.numBandFilterOrder.Location = new System.Drawing.Point(177, 33);
      this.numBandFilterOrder.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numBandFilterOrder.Name = "numBandFilterOrder";
      this.numBandFilterOrder.Size = new System.Drawing.Size(70, 20);
      this.numBandFilterOrder.TabIndex = 2;
      this.numBandFilterOrder.Value = new decimal(new int[] {
            6,
            0,
            0,
            0});
      // 
      // chbCenter
      // 
      this.chbCenter.AutoSize = true;
      this.chbCenter.Location = new System.Drawing.Point(13, 10);
      this.chbCenter.Name = "chbCenter";
      this.chbCenter.Size = new System.Drawing.Size(163, 17);
      this.chbCenter.TabIndex = 0;
      this.chbCenter.Text = "Применять центрирование";
      this.chbCenter.UseVisualStyleBackColor = true;
      // 
      // cbBandPassFreq
      // 
      this.cbBandPassFreq.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbBandPassFreq.DropDownWidth = 70;
      this.cbBandPassFreq.FormatString = "N0";
      this.cbBandPassFreq.FormattingEnabled = true;
      this.cbBandPassFreq.Location = new System.Drawing.Point(230, 58);
      this.cbBandPassFreq.Name = "cbBandPassFreq";
      this.cbBandPassFreq.Size = new System.Drawing.Size(17, 21);
      this.cbBandPassFreq.TabIndex = 5;
      // 
      // EnvelopeDlg
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 124);
      this.Controls.Add(this.numBandPassFreq);
      this.Controls.Add(this.labelBandFilterOrder);
      this.Controls.Add(this.numBandFilterOrder);
      this.Controls.Add(this.chbCenter);
      this.Controls.Add(labelFilterFreq);
      this.Controls.Add(this.cbBandPassFreq);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.MaximizeBox = false;
      this.Name = "EnvelopeDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Расчет огибающей";
      this.Load += new System.EventHandler(this.RoundedSpectrDlg_Load);
      ((System.ComponentModel.ISupportInitialize)(this.numBandPassFreq)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numBandFilterOrder)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.NumericUpDown numBandPassFreq;
    private System.Windows.Forms.Label labelBandFilterOrder;
    private System.Windows.Forms.NumericUpDown numBandFilterOrder;
    private System.Windows.Forms.CheckBox chbCenter;
    private System.Windows.Forms.ComboBox cbBandPassFreq;

  }
}